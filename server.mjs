import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

async function loadEnv() {
  try {
    const raw = await readFile(path.join(ROOT, '.env'), 'utf8');
    for (const row of raw.split(/\r?\n/)) {
      const line = row.trim();
      if (!line || line.startsWith('#')) continue;
      const at = line.indexOf('=');
      if (at < 1) continue;
      const key = line.slice(0, at).trim();
      let value = line.slice(at + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
      if (process.env[key] === undefined) process.env[key] = value;
    }
  } catch {}
}
await loadEnv();

const PORT = Number(process.env.PORT || 8787);
const missing = v => !v || /^(PASTE_|your_|CHANGE_ME)/i.test(v);

function sendJSON(res, status, data) {
  res.writeHead(status, {'content-type':'application/json; charset=utf-8','cache-control':'no-store'});
  res.end(JSON.stringify(data));
}
async function readJSON(req) {
  let raw = '', size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4_000_000) throw new Error('Request terlalu besar.');
    raw += chunk;
  }
  return JSON.parse(raw || '{}');
}
function cleanMessages(messages) {
  return (Array.isArray(messages) ? messages : [])
    .filter(m => m && typeof m.content === 'string' && m.content.trim())
    .map(m => ({ role: ['assistant','system'].includes(m.role) ? m.role : 'user', content: m.content.trim() }));
}
// Format XENZIO_REDEEM_CODES di .env (pisah ; per kode):
// KODE1:plan:pro:1;KODE2:model:gemini:24  -> KODE1 buka Paket Pro selamanya, KODE2 buka model gemini 24 jam
function parseRedeemCodes() {
  const raw = process.env.XENZIO_REDEEM_CODES || '';
  const out = {};
  for (const chunk of raw.split(';')) {
    const parts = chunk.trim().split(':');
    if (parts.length < 3) continue;
    const [code, type, val, extra] = parts;
    if (!code) continue;
    if (type === 'plan') out[code.toUpperCase()] = { type: 'plan', plan: val, permanent: extra !== '0' };
    if (type === 'model') out[code.toUpperCase()] = { type: 'unlock_model', unlockModel: val, hours: Number(extra) || 24 };
  }
  return out;
}
function providerOf(value) {
  const p = String(value || process.env.XENZIO_DEFAULT_PROVIDER || 'openrouter').toLowerCase();
  return ['gemini','openai','openrouter'].includes(p) ? p : 'openrouter';
}
async function parse(response) {
  const raw = await response.text();
  try { return JSON.parse(raw); } catch { return { raw }; }
}
function geminiContents(messages) {
  // Format resmi Gemini generateContent: array `contents` dengan role + parts.
  // System message digabung jadi satu blok teks di awal (Gemini tidak selalu
  // punya system role yang konsisten di semua versi model).
  const sys = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
  const turns = messages.filter(m => m.role !== 'system').map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }]
  }));
  if (sys) {
    if (turns.length && turns[0].role === 'user') turns[0].parts[0].text = sys + '\n\n' + turns[0].parts[0].text;
    else turns.unshift({ role: 'user', parts: [{ text: sys }] });
  }
  return turns;
}
function geminiText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) return parts.map(p => p?.text || '').join('');
  return '';
}

async function callAI(payload) {
  const provider = providerOf(payload.provider);
  const messages = cleanMessages(payload.messages);
  if (!messages.length) throw new Error('Pesan kosong.');

  if (provider === 'gemini') {
    const key = String(process.env.GEMINI_API_KEY || '').trim();
    if (missing(key)) throw new Error('GEMINI_API_KEY belum diisi di .env.');
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    // Endpoint resmi Google Generative Language API (bukan "/v1beta/interactions" yang tidak ada -> penyebab HTTP 404).
    const base = String(process.env.GEMINI_API_URL || 'https://generativelanguage.googleapis.com/v1beta').trim().replace(/\/interactions\/?$/i, '').replace(/\/+$/, '');
    const url = `${base}/models/${encodeURIComponent(model)}:generateContent`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type':'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: geminiContents(messages) })
    });
    const data = await parse(response);
    if (!response.ok) throw new Error(data?.error?.message || `Gemini HTTP ${response.status}`);
    const text = geminiText(data);
    if (!text.trim()) throw new Error('Gemini tidak mengembalikan teks jawaban.');
    return { provider, model, text };
  }

  const openrouter = provider === 'openrouter';
  const key = openrouter ? process.env.OPENROUTER_API_KEY : process.env.OPENAI_API_KEY;
  if (missing(key)) throw new Error(`${openrouter ? 'OPENROUTER' : 'OPENAI'}_API_KEY belum diisi di .env.`);
  const model = openrouter ? (process.env.OPENROUTER_MODEL || '@preset/xperia-hub') : (process.env.OPENAI_MODEL || 'gpt-4o-mini');
  const url = openrouter
    ? (process.env.OPENROUTER_API_URL || 'https://openrouter.ai/api/v1/chat/completions')
    : (process.env.OPENAI_API_URL || 'https://api.openai.com/v1/chat/completions');
  const headers = { 'content-type':'application/json', authorization:`Bearer ${key}` };
  if (openrouter) {
    headers['HTTP-Referer'] = process.env.XENZIO_SITE_URL || '';
    if (!headers['HTTP-Referer']) delete headers['HTTP-Referer'];
    headers['X-Title'] = 'XenzioChat';
  }
  const response = await fetch(url, { method:'POST', headers, body:JSON.stringify({ model, messages, stream:false }) });
  const data = await parse(response);
  if (!response.ok) throw new Error(data?.error?.message || `Provider HTTP ${response.status}`);
  const content = data?.choices?.[0]?.message?.content;
  const text = typeof content === 'string' ? content : Array.isArray(content) ? content.map(x => x?.text || '').join('') : '';
  if (!text.trim()) throw new Error('Provider tidak mengembalikan jawaban.');
  return { provider, model, text };
}
function sendSSE(res, text, meta={}) {
  res.writeHead(200, {'content-type':'text/event-stream; charset=utf-8','cache-control':'no-cache, no-transform','connection':'keep-alive','x-accel-buffering':'no'});
  const chunkSize = 180;
  for (let i=0; i<text.length; i+=chunkSize) {
    res.write(`data: ${JSON.stringify({choices:[{delta:{content:text.slice(i,i+chunkSize)}}],xenzio:meta})}\n\n`);
  }
  res.end('data: [DONE]\n\n');
}
const MIME={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8'};
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url||'/','http://localhost');
  if(req.method==='POST'&&url.pathname==='/api/chat'){
    try{
      const payload=await readJSON(req);
      const result=await callAI(payload);
      if(payload.stream) sendSSE(res,result.text,{provider:result.provider,model:result.model});
      else sendJSON(res,200,{choices:[{message:{role:'assistant',content:result.text}}],xenzio:{provider:result.provider,model:result.model}});
    }catch(error){ sendJSON(res,500,{error:{message:error?.message||'Server error'}}); }
    return;
  }
  if(req.method==='GET'&&url.pathname==='/api/health'){sendJSON(res,200,{ok:true,provider:providerOf()});return;}
  // Endpoint ini sebelumnya dipanggil frontend tapi belum pernah ada -> penyebab "Error: HTTP 404".
  // Kode redeem diatur lewat XENZIO_REDEEM_CODES di .env, format: KODE:plan:gratis|pro|maks atau KODE:model:<value>:<jam>
  if(req.method==='POST'&&url.pathname==='/api/redeem'){
    try{
      const body=await readJSON(req);
      const code=String(body.code||'').trim().toUpperCase();
      const entry=parseRedeemCodes()[code];
      if(!code||!entry) return sendJSON(res,200,{success:false,error:'Kode gak valid atau udah gak berlaku'});
      return sendJSON(res,200,{success:true,...entry});
    }catch{ return sendJSON(res,500,{success:false,error:'Server error'}); }
  }
  if(req.method==='GET'&&url.pathname==='/api/promo-featured'){
    const code=String(process.env.XENZIO_PROMO_FEATURED_CODE||'').trim();
    return sendJSON(res,200,code?{code}:{code:null});
  }
  const pathname=url.pathname==='/'?'/index.html':url.pathname;
  const file=path.resolve(ROOT,'.'+pathname);
  if(!file.startsWith(ROOT)) return sendJSON(res,400,{error:'Bad path'});
  try{
    const info=await stat(file); if(!info.isFile()) throw new Error();
    const content=await readFile(file);
    res.writeHead(200,{'content-type':MIME[path.extname(file)]||'application/octet-stream'});res.end(content);
  }catch{sendJSON(res,404,{error:'Not found'});}
});
server.listen(PORT,'0.0.0.0',()=>console.log(`XenzioChat berjalan di port ${PORT} (akses melalui IP/domain VPS)`));

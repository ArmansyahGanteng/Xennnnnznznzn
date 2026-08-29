// XenzioChat menggunakan backend lokal /api/chat agar API key tidak perlu ditaruh di browser.
const SERVER_URL = window.location.origin;
localStorage.setItem('xenziochat_server_url_v1', SERVER_URL);

// Migrate the older OxyChat storage namespace once.
for (const key of Object.keys(localStorage)) {
  if (key.startsWith('oxychat_')) {
    const next = key.replace(/^oxychat_/, 'xenziochat_');
    if (localStorage.getItem(next) === null) localStorage.setItem(next, localStorage.getItem(key));
  }
}

// ==== Device id (dipakai buat identifikasi ringan, BUKAN buat ban) ====
const LS_DEVICE_ID = 'xenziochat_device_id_v1';
function getDeviceId() {
  let id = localStorage.getItem(LS_DEVICE_ID);
  if (!id) {
    id = 'dev_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 12);
    localStorage.setItem(LS_DEVICE_ID, id);
  }
  return id;
}

// ==== Auto-update checker ====
// Biar user gak perlu manual hapus data browser tiap ada update.
// APP_VERSION di sini HARUS sama dengan isi version.json — begitu kamu deploy versi baru,
// update angka ini + isi version.json (bisa pake timestamp, format bebas asal beda tiap deploy).
const APP_VERSION = '1788006539';
function checkForAppUpdate() {
  fetch('version.json?t=' + Date.now(), { cache: 'no-store' })
    .then(r => r.ok ? r.json() : null)
    .then(data => {
      if (data && data.version && data.version !== APP_VERSION) showUpdateToast();
    })
    .catch(() => {});
}
function showUpdateToast() {
  if (document.getElementById('app-update-toast')) return;
  const boot = () => {
    const el = document.createElement('div');
    el.id = 'app-update-toast';
    el.innerHTML = 'Ada update baru <button id="app-update-refresh-btn" type="button">Refresh</button>';
    document.body.appendChild(el);
    document.getElementById('app-update-refresh-btn').onclick = () => location.reload();
  };
  if (document.body) boot();
  else document.addEventListener('DOMContentLoaded', boot);
}
checkForAppUpdate();
setInterval(checkForAppUpdate, 5 * 60 * 1000); // cek ulang tiap 5 menit
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForAppUpdate(); });

// XenzioChat hanya memakai tiga provider yang dipilih di UI.
function getProviderName(modelValue) {
  const value = String(modelValue || '').toLowerCase();
  if (value === 'gemini') return 'gemini';
  if (value === 'openai') return 'openai';
  return 'openrouter';
}
async function callXenzioAPI(modelValue, body, extraOpts = {}) {
  try {
    const res = await fetch(SERVER_URL.replace(/\/+$/, '') + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Device-Id': getDeviceId() },
      body: JSON.stringify({ provider: getProviderName(modelValue), ...body }),
      ...extraOpts
    });
    if (typeof document !== 'undefined') document.getElementById('server-down-banner')?.classList.remove('show');
    return res;
  } catch (err) {
    if (err.name !== 'AbortError' && typeof document !== 'undefined') {
      document.getElementById('server-down-banner')?.classList.add('show');
    }
    throw err;
  }
}
const VISION_MODEL = null;
const VISION_CAPABLE_MODELS = [];
const LS_KEY    = 'xenziochat_sessions_v1';
const LS_ACTIVE = 'xenziochat_active_v1';
const LS_MODEL  = 'xenziochat_model_v1';
const LS_NAME   = 'xenziochat_username_v1';
const LS_PICTURE = 'xenziochat_userpicture_v1';
const LS_EMAIL   = 'xenziochat_useremail_v1';
const LS_THEME  = 'xenziochat_theme_v1';
const LS_FONT   = 'xenziochat_font_v1';
const LS_UISIZE = 'xenziochat_uisize_v1';
const LS_TEXTSIZE = 'xenziochat_textsize_v1';
const LS_CUSTOM_INSTR = 'xenziochat_custom_instr_v1';
const LS_CHATMODE = 'xenziochat_chatmode_v1';
let userPicture = localStorage.getItem(LS_PICTURE) || '';
let userEmail = localStorage.getItem(LS_EMAIL) || '';
const LS_GOOGLE_NAME = 'xenziochat_google_name_v1';
const LS_GOOGLE_PICTURE = 'xenziochat_google_picture_v1';
const LS_IS_TRIAL = 'xenziochat_is_trial_v1';
const LS_PLAN = 'xenziochat_plan_v1';
const LS_PLAN_CHOSEN = 'xenziochat_plan_chosen_v1';
const LS_MODEL_UNLOCK_PREFIX = 'xenziochat_model_unlock_v1__';

// ==== Penanda akun (biar tiap akun Google beda storage & riwayat chat) ====
// accountKey() balikin id unik per akun: 'g_<email>' buat akun Google, 'trial' buat mode uji coba,
// atau '' (bucket lama/anonim) kalau belum ada yang login sama sekali.
function sanitizeAcctPart(s) { return (s || '').toLowerCase().replace(/[^a-z0-9]/g, '_'); }
function accountKey() {
  if (userEmail) return 'g_' + sanitizeAcctPart(userEmail);
  if (localStorage.getItem(LS_IS_TRIAL) === '1') return 'trial';
  return '';
}
function scopedKey(base) {
  const ak = accountKey();
  return ak ? (base + '__' + ak) : base;
}
// Sekali pindah dari versi lama (storage global) ke versi per-akun ini, data lama (kalau ada)
// dipindah otomatis ke akun Google pertama yang login, biar riwayat chat lama gak hilang.
function migrateLegacyAccountData(targetAk) {
  if (!targetAk) return;
  [LS_KEY, LS_ACTIVE, LS_PLAN, LS_PLAN_CHOSEN].forEach(base => {
    const legacyVal = localStorage.getItem(base);
    const scoped = base + '__' + targetAk;
    if (legacyVal !== null && localStorage.getItem(scoped) === null) {
      localStorage.setItem(scoped, legacyVal);
      localStorage.removeItem(base);
    }
  });
}

const PLANS = {
  gratis: { label: 'Paket Awal', keyLimit: '1x', msgLimit: '10', harga: 'FREE' },
  pro:    { label: 'Paket Pro', keyLimit: '5x', msgLimit: '15', harga: '10K' },
  maks:   { label: 'Paket Maks', keyLimit: '10x', msgLimit: '30', harga: '15K' }
};
const LS_MSG_COUNT = 'xenziochat_msgcount_v1';
const LS_MSG_WINDOW_START = 'xenziochat_msgwindow_v1';
const MSG_LIMIT_WINDOW_MS = 15 * 60 * 1000; // reset tiap 15 menit
function getMsgWindowStart() {
  const v = parseInt(localStorage.getItem(scopedKey(LS_MSG_WINDOW_START)) || '0', 10);
  return isNaN(v) ? 0 : v;
}
function ensureMsgWindowFresh() {
  const start = getMsgWindowStart();
  const now = Date.now();
  if (!start) {
    localStorage.setItem(scopedKey(LS_MSG_WINDOW_START), String(now));
    return;
  }
  if (now - start >= MSG_LIMIT_WINDOW_MS) {
    localStorage.setItem(scopedKey(LS_MSG_WINDOW_START), String(now));
    localStorage.setItem(scopedKey(LS_MSG_COUNT), '0');
  }
}
function getMsgCount() {
  ensureMsgWindowFresh();
  const v = parseInt(localStorage.getItem(scopedKey(LS_MSG_COUNT)) || '0', 10);
  return isNaN(v) ? 0 : v;
}
function incrementMsgCount() {
  ensureMsgWindowFresh();
  const v = getMsgCount() + 1;
  localStorage.setItem(scopedKey(LS_MSG_COUNT), String(v));
  updateLimitBannerUI();
  return v;
}
function resetMsgCount() {
  localStorage.setItem(scopedKey(LS_MSG_COUNT), '0');
  localStorage.setItem(scopedKey(LS_MSG_WINDOW_START), String(Date.now()));
  updateLimitBannerUI();
}
function getMsgWindowRemainingMs() {
  const start = getMsgWindowStart();
  if (!start) return 0;
  const remain = MSG_LIMIT_WINDOW_MS - (Date.now() - start);
  return remain > 0 ? remain : 0;
}
function getCurrentMsgLimit() {
  const p = PLANS[currentPlan] || PLANS.gratis;
  return parseInt(p.msgLimit, 10) || 0;
}
function isMsgLimitReached() {
  return getMsgCount() >= getCurrentMsgLimit();
}
function formatMmSs(ms) {
  const totalSec = Math.ceil(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m + ':' + String(s).padStart(2, '0');
}
function updateLimitBannerUI() {
  const banner = document.getElementById('limit-banner');
  const inputBox = document.getElementById('input-box');
  const timerBox = document.getElementById('limit-timer-box');
  const timerText = document.getElementById('limit-timer-text');
  if (!banner || !inputBox) return;
  const reached = isMsgLimitReached();
  banner.classList.toggle('show', reached);
  inputBox.classList.toggle('limit-locked', reached);
  if (timerBox) timerBox.classList.toggle('show', reached);
  if (reached && timerText) {
    const remain = getMsgWindowRemainingMs();
    timerText.textContent = 'Reset dalam ' + formatMmSs(remain);
  }
}
setInterval(() => { updateLimitBannerUI(); }, 1000);
let currentPlan = localStorage.getItem(scopedKey(LS_PLAN)) || 'gratis';
let pendingPlanChoice = null;
function applyPlan(p) {
  if (!PLANS[p]) p = 'gratis';
  currentPlan = p;
  localStorage.setItem(scopedKey(LS_PLAN), currentPlan);
}
// Semua kode redeem sekarang divalidasi & disimpen stoknya di SERVER (redeem-system.js),
// bukan di sini lagi. File ini gak nyimpen daftar kode apapun.
// Sistem unlock generik per-model (gantiin yang dulu cuma khusus Spectrax) —
// tiap model punya key localStorage sendiri, jadi kode redeem apapun bisa buka model manapun.
function getModelUnlockUntil(modelValue) {
  const v = parseInt(localStorage.getItem(scopedKey(LS_MODEL_UNLOCK_PREFIX + modelValue)) || '0', 10);
  return isNaN(v) ? 0 : v;
}
function isModelUnlocked(modelValue) { return Date.now() < getModelUnlockUntil(modelValue); }

const MODELS = [
  { group:'XenzioChat AI', items:[
    { label:'Gemini', value:'gemini', icon:'<svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg"><path d="M8 1L14.2 6.6 8 15 1.8 6.6Z" fill="currentColor" opacity="0.9"/><path d="M8 1L14.2 6.6H1.8Z" fill="currentColor" opacity="0.5"/><path d="M4.6 6.6H11.4L8 12.2Z" fill="#fff" opacity="0.35"/></svg>' },
    { label:'OpenAI', value:'openai', icon:'<svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg"><circle cx="8" cy="8" r="1.9" fill="currentColor"/><ellipse cx="8" cy="8" rx="6.4" ry="2.5" fill="none" stroke="currentColor" stroke-width="1.1"/><ellipse cx="8" cy="8" rx="6.4" ry="2.5" fill="none" stroke="currentColor" stroke-width="1.1" transform="rotate(60 8 8)"/><ellipse cx="8" cy="8" rx="6.4" ry="2.5" fill="none" stroke="currentColor" stroke-width="1.1" transform="rotate(120 8 8)"/></svg>' },
    { label:'Xenzio', value:'openrouter', icon:'<svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg"><rect x="1" y="1" width="14" height="14" rx="4" fill="currentColor" opacity="0.16"/><path d="M4.3 4.3L11.7 11.7M11.7 4.3L4.3 11.7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' }
  ]},
  { group:'AI Kreator', items:[
    { label:'Fish Audio', value:'fish-audio', icon:'<svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg"><path d="M8 2C5.2 2 3 4.2 3 7M8 2C10.8 2 13 4.2 13 7M8 2V11M8 14a3 3 0 100-6 3 3 0 000 6Z" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>', pro:true },
    { label:'North Mini Code', value:'north-code', icon:'<svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg"><path d="M5.5 3l-2 5 2 5M10.5 3l2 5-2 5M8 2v12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>', pro:true },
    { label:'Deepgram Flux TTS', value:'deepgram-tts', icon:'<svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg"><path d="M8 2v12M3 7v2M6 5v6M10 5v6M13 7v2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>', pro:true },
    { label:'Ling 3.0 Flash Fin', value:'ling-flash', icon:'<svg width="14" height="14" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg"><path d="M2 8l6-6 6 6-2 2H8v4H6v-4H4l-2-2Z" fill="currentColor" opacity="0.8"/></svg>', pro:true }
  ]}
];

let sessions = {};

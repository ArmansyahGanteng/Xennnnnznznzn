// ==== Global Chat Message Storage ====
const LS_GLOBAL_MESSAGES = 'xenzio_global_messages';
const GLOBAL_MSG_LIMIT = 1000;

function saveGlobalMessage(msg) {
  try {
    let messages = JSON.parse(localStorage.getItem(LS_GLOBAL_MESSAGES) || '[]');
    // Simpan pesan baru di akhir (biar sorted by time)
    messages.push(msg);
    // Limit storage, buang pesan lama jika terlalu banyak
    if (messages.length > GLOBAL_MSG_LIMIT) {
      messages = messages.slice(-GLOBAL_MSG_LIMIT);
    }
    localStorage.setItem(LS_GLOBAL_MESSAGES, JSON.stringify(messages));
    // Render ulang global chat jika sedang aktif
    if (chatMode === 'global') {
      renderGlobalMessages();
    }
  } catch (e) {
    console.error('Error saving global message:', e);
  }
}

function getGlobalMessages() {
  try {
    const messages = JSON.parse(localStorage.getItem(LS_GLOBAL_MESSAGES) || '[]');
    return messages || [];
  } catch (e) {
    console.error('Error loading global messages:', e);
    return [];
  }
}

function renderGlobalMessages() {
  const container = document.getElementById('msgs');
  if (!container || chatMode !== 'global') return;

  const messages = getGlobalMessages();
  
  container.innerHTML = '';
  
  if (messages.length === 0) {
    container.innerHTML = '<div id="empty-state" style="flex:1;display:flex;align-items:center;justify-content:center;color:var(--text-muted);font-size:14px;padding:20px;text-align:center;"><div>Belum ada pesan di Global Chat. Mulai obrolan dulu!</div></div>';
    return;
  }

  // Render dari terbaru ke terlama (newest at bottom)
  messages.forEach(msg => {
    const row = document.createElement('div');
    row.className = 'global-msg-row';
    row.innerHTML = `
      <div class="global-msg-container">
        <div class="global-msg-profile">
          <div class="global-msg-avatar">${msg.userAvatar ? '<img src="' + msg.userAvatar + '">' : (msg.userName ? msg.userName.charAt(0) : '?')}</div>
          <div class="global-msg-meta">
            <div class="global-msg-name">${escHtml(msg.userName || 'Anonymous')}</div>
            <div class="global-msg-time">${formatTimestamp(msg.ts)}</div>
          </div>
        </div>
        <div class="global-msg-content">${renderMDInline(msg.content)}</div>
        <div class="global-msg-actions">
          <button class="global-msg-btn" onclick="likeGlobalMessage('${msg.id}')">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
            </svg>
            <span>${msg.likes || 0}</span>
          </button>
          <button class="global-msg-btn" onclick="replyToGlobalMessage('${msg.id}')">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="23 6 20 3 3 20 7 21 21 7"></polyline>
            </svg>
            <span>Balas</span>
          </button>
        </div>
      </div>
    `;
    container.appendChild(row);
  });

  // Auto scroll ke bawah
  container.scrollTop = container.scrollHeight;
}

function likeGlobalMessage(msgId) {
  try {
    let messages = JSON.parse(localStorage.getItem(LS_GLOBAL_MESSAGES) || '[]');
    const msg = messages.find(m => m.id === msgId);
    if (msg) {
      msg.likes = (msg.likes || 0) + 1;
      localStorage.setItem(LS_GLOBAL_MESSAGES, JSON.stringify(messages));
      renderGlobalMessages();
      toast('Kasih like!');
    }
  } catch (e) {
    console.error('Error liking message:', e);
  }
}

function replyToGlobalMessage(msgId) {
  const messages = getGlobalMessages();
  const msg = messages.find(m => m.id === msgId);
  if (msg) {
    const replyText = '@' + msg.userName + ' ';
    $input.value = replyText;
    $input.focus();
    autoResize($input);
  }
}

function formatTimestamp(ts) {
  const now = Date.now();
  const diff = now - ts;
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (mins < 1) return 'baru saja';
  if (mins < 60) return mins + 'm lalu';
  if (hours < 24) return hours + 'h lalu';
  if (days < 7) return days + 'd lalu';

  const date = new Date(ts);
  return date.getDate() + '/' + (date.getMonth() + 1) + '/' + date.getFullYear();
}

function switchToGlobalChat() {
  chatMode = 'global';
  localStorage.setItem(LS_CHAT_MODE, 'global');
  activeId = null;
  renderHistList();
  renderGlobalMessages();
  updateTopbarTitle();
  $input.placeholder = 'Ketik pesan di Global Chat...';
}

function switchToNormalChat() {
  chatMode = 'normal';
  localStorage.setItem(LS_CHAT_MODE, 'normal');
  if (sessions && Object.keys(sessions).length > 0) {
    const sessionIds = Object.keys(sessions);
    activeId = sessionIds[sessionIds.length - 1];
  } else {
    activeId = null;
  }
  renderHistList();
  renderMessages();
  updateTopbarTitle();
  $input.placeholder = 'Ketik pesan...';
}

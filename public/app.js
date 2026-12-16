const STORAGE = {
  username: 'gapjoon.username',
  token: 'gapjoon.token',
  theme: 'gapjoon.theme',
  draft: 'gapjoon.draft',
};

const $ = (id) => document.getElementById(id);

const welcomeEl = $('welcome');
const chatEl = $('chat');
const registerForm = $('register-form');
const usernameInput = $('username-input');
const registerError = $('register-error');
const registerBtn = $('register-btn');
const messagesEl = $('messages');
const loadOlderBtn = $('load-older');
const draftEl = $('draft');
const composer = $('composer');
const sendBtn = $('send-btn');
const connStatus = $('conn-status');
const onlineList = $('online-list');
const sidebar = $('sidebar');
const onlineToggle = $('online-toggle');
const themeBtn = $('theme-btn');
const logoutBtn = $('logout-btn');

/** @type {WebSocket | null} */
let ws = null;
let reconnectAttempt = 0;
let reconnectTimer = null;
let intentionalClose = false;
let selfUsername = null;
let hasMore = false;
let oldestTs = null;
/** @type {Set<string>} */
const seenIds = new Set();

function getCreds() {
  try {
    const username = localStorage.getItem(STORAGE.username);
    const token = localStorage.getItem(STORAGE.token);
    if (username && token) return { username, token };
  } catch {
    /* ignore */
  }
  return null;
}

function setCreds(username, token) {
  localStorage.setItem(STORAGE.username, username);
  localStorage.setItem(STORAGE.token, token);
}

function clearCreds() {
  localStorage.removeItem(STORAGE.username);
  localStorage.removeItem(STORAGE.token);
}

function showRegisterError(msg) {
  if (!msg) {
    registerError.hidden = true;
    registerError.textContent = '';
    return;
  }
  registerError.hidden = false;
  registerError.textContent = msg;
}

function showWelcome() {
  welcomeEl.hidden = false;
  chatEl.hidden = true;
}

function showChat() {
  welcomeEl.hidden = true;
  chatEl.hidden = false;
  restoreDraft();
  resizeDraft();
  draftEl.focus();
}

/* —— Theme —— */
function resolveTheme(mode) {
  if (mode === 'light') return 'light';
  if (mode === 'dark') return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function applyTheme(mode) {
  const m = mode || localStorage.getItem(STORAGE.theme) || 'system';
  document.documentElement.dataset.theme = m;
  document.documentElement.dataset.resolved = resolveTheme(m);
  const label =
    m === 'system' ? 'Theme: system' : m === 'light' ? 'Theme: light' : 'Theme: dark';
  themeBtn.textContent = label;
}

function cycleTheme() {
  const cur = localStorage.getItem(STORAGE.theme) || 'system';
  const next = cur === 'system' ? 'light' : cur === 'light' ? 'dark' : 'system';
  localStorage.setItem(STORAGE.theme, next);
  applyTheme(next);
}

themeBtn.addEventListener('click', cycleTheme);
window
  .matchMedia('(prefers-color-scheme: dark)')
  .addEventListener('change', () => {
    if ((localStorage.getItem(STORAGE.theme) || 'system') === 'system') {
      applyTheme('system');
    }
  });
applyTheme();

/* —— Draft —— */
function restoreDraft() {
  try {
    const d = localStorage.getItem(STORAGE.draft);
    if (d != null) draftEl.value = d;
  } catch {
    /* ignore */
  }
  updateDraftAlign();
}

function saveDraft() {
  try {
    localStorage.setItem(STORAGE.draft, draftEl.value);
  } catch {
    /* ignore */
  }
}

function updateDraftAlign() {
  // dir=auto on textarea handles most cases; keep unicode-bidi via CSS
  draftEl.setAttribute('dir', 'auto');
}

function resizeDraft() {
  draftEl.style.height = 'auto';
  draftEl.style.height = Math.min(draftEl.scrollHeight, 160) + 'px';
}

draftEl.addEventListener('input', () => {
  saveDraft();
  updateDraftAlign();
  resizeDraft();
});

/* —— Connection status —— */
function setConn(state, label) {
  connStatus.dataset.state = state;
  connStatus.textContent = label;
}

/* —— Messages / bidi —— */
const URL_RE = /\bhttps?:\/\/[^\s<>"']+/gi;

/**
 * Split into lines; each line is a block with dir=auto.
 * Optional safe http(s) linkification via text nodes + <a>.
 * @param {HTMLElement} container
 * @param {string} text
 */
function renderMessageBody(container, text) {
  container.replaceChildren();
  const lines = text.split('\n');
  for (const line of lines) {
    const lineEl = document.createElement('span');
    lineEl.className = 'msg-line';
    lineEl.dir = 'auto';
    appendLinkedText(lineEl, line);
    container.appendChild(lineEl);
  }
}

/**
 * @param {HTMLElement} parent
 * @param {string} text
 */
function appendLinkedText(parent, text) {
  URL_RE.lastIndex = 0;
  let last = 0;
  let m;
  while ((m = URL_RE.exec(text)) !== null) {
    if (m.index > last) {
      parent.appendChild(document.createTextNode(text.slice(last, m.index)));
    }
    const a = document.createElement('a');
    a.href = m[0];
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = m[0];
    parent.appendChild(a);
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    parent.appendChild(document.createTextNode(text.slice(last)));
  }
  if (last === 0 && text.length === 0) {
    parent.appendChild(document.createTextNode(''));
  }
}

function formatTime(ts) {
  try {
    return new Date(ts).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(ts);
  }
}

function isNearBottom(el, threshold = 80) {
  return el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
}

/**
 * @param {{ id?: string, username: string, text: string, ts: number }} msg
 * @param {{ prepend?: boolean }} [opts]
 */
function appendChatMessage(msg, opts = {}) {
  if (msg.id && seenIds.has(msg.id)) return;
  if (msg.id) seenIds.add(msg.id);

  const stick = !opts.prepend && isNearBottom(messagesEl);

  const el = document.createElement('article');
  el.className = 'msg' + (msg.username === selfUsername ? ' mine' : '');
  if (msg.id) el.dataset.id = msg.id;

  const meta = document.createElement('div');
  meta.className = 'msg-meta';

  const name = document.createElement('bdi');
  name.className = 'name';
  name.textContent = msg.username;

  const time = document.createElement('span');
  time.className = 'time';
  time.textContent = formatTime(msg.ts);

  meta.append(name, time);

  const body = document.createElement('div');
  body.className = 'msg-body';
  body.dir = 'auto';
  renderMessageBody(body, msg.text);

  el.append(meta, body);

  if (opts.prepend) {
    messagesEl.prepend(el);
  } else {
    messagesEl.append(el);
    if (stick) messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  if (oldestTs == null || msg.ts < oldestTs) oldestTs = msg.ts;
}

function appendSystem(text, ts) {
  const stick = isNearBottom(messagesEl);
  const el = document.createElement('div');
  el.className = 'msg system';
  const span = document.createElement('span');
  span.dir = 'auto';
  span.textContent = text;
  const time = document.createElement('span');
  time.className = 'time';
  time.style.marginInlineStart = '0.5rem';
  time.textContent = formatTime(ts || Date.now());
  el.append(span, time);
  messagesEl.append(el);
  if (stick) messagesEl.scrollTop = messagesEl.scrollHeight;
}

function updateOnline(list) {
  onlineList.replaceChildren();
  for (const name of list || []) {
    const li = document.createElement('li');
    const bdi = document.createElement('bdi');
    bdi.textContent = name;
    li.appendChild(bdi);
    onlineList.appendChild(li);
  }
}

function updateLoadOlder() {
  loadOlderBtn.hidden = !hasMore;
}

/* —— WebSocket —— */
function wsUrl() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/ws`;
}

function connect() {
  intentionalClose = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  const creds = getCreds();
  if (!creds) {
    showWelcome();
    return;
  }

  selfUsername = creds.username;
  showChat();
  setConn('connecting', 'Connecting…');

  try {
    ws = new WebSocket(wsUrl());
  } catch {
    setConn('error', 'Connection error');
    scheduleReconnect();
    return;
  }

  ws.addEventListener('open', () => {
    reconnectAttempt = 0;
    setConn('open', 'Connected');
    ws.send(
      JSON.stringify({
        type: 'auth',
        username: creds.username,
        token: creds.token,
      })
    );
  });

  ws.addEventListener('message', (ev) => {
    let data;
    try {
      data = JSON.parse(ev.data);
    } catch {
      return;
    }
    handleServerMessage(data);
  });

  ws.addEventListener('close', () => {
    ws = null;
    if (intentionalClose) return;
    setConn('closed', 'Disconnected — reconnecting…');
    scheduleReconnect();
  });

  ws.addEventListener('error', () => {
    setConn('error', 'Connection error');
  });
}

function scheduleReconnect() {
  if (intentionalClose) return;
  const delay = Math.min(30000, 500 * Math.pow(2, reconnectAttempt));
  reconnectAttempt += 1;
  setConn('connecting', `Reconnecting in ${Math.round(delay / 1000)}s…`);
  reconnectTimer = setTimeout(connect, delay);
}

function handleServerMessage(data) {
  switch (data.type) {
    case 'welcome': {
      selfUsername = data.username;
      seenIds.clear();
      messagesEl.replaceChildren();
      oldestTs = null;
      hasMore = !!data.hasMore;
      for (const m of data.messages || []) {
        appendChatMessage(m);
      }
      updateLoadOlder();
      updateOnline(data.online);
      messagesEl.scrollTop = messagesEl.scrollHeight;
      break;
    }
    case 'chat':
      if (data.message) appendChatMessage(data.message);
      break;
    case 'history': {
      const prevHeight = messagesEl.scrollHeight;
      const list = data.messages || [];
      for (let i = list.length - 1; i >= 0; i--) {
        appendChatMessage(list[i], { prepend: true });
      }
      hasMore = !!data.hasMore;
      updateLoadOlder();
      messagesEl.scrollTop = messagesEl.scrollHeight - prevHeight;
      break;
    }
    case 'system': {
      const who = data.username || '?';
      if (data.kind === 'join') {
        appendSystem(`${who} joined`, data.ts);
      } else if (data.kind === 'leave') {
        appendSystem(`${who} left`, data.ts);
      }
      if (data.online) updateOnline(data.online);
      break;
    }
    case 'presence':
      updateOnline(data.online);
      break;
    case 'auth_error':
      clearCreds();
      intentionalClose = true;
      try {
        ws?.close();
      } catch {
        /* ignore */
      }
      showWelcome();
      showRegisterError(data.error || 'Session expired. Choose a username again.');
      break;
    case 'error':
      // Soft errors (rate limit, validation) — could toast; keep subtle
      if (data.error) {
        appendSystem(data.error, Date.now());
      }
      break;
    default:
      break;
  }
}

loadOlderBtn.addEventListener('click', () => {
  if (!ws || ws.readyState !== WebSocket.OPEN || oldestTs == null) return;
  ws.send(JSON.stringify({ type: 'history', beforeTs: oldestTs }));
});

composer.addEventListener('submit', (e) => {
  e.preventDefault();
  sendCurrent();
});

draftEl.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.isComposing || e.keyCode === 229) return;
  if (e.shiftKey) return;
  e.preventDefault();
  sendCurrent();
});

function sendCurrent() {
  const text = draftEl.value;
  if (!text.trim()) return;
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    appendSystem('Not connected — message kept in draft.', Date.now());
    return;
  }
  ws.send(JSON.stringify({ type: 'chat', text }));
  draftEl.value = '';
  saveDraft();
  resizeDraft();
}

/* —— Register —— */
registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  showRegisterError('');
  registerBtn.disabled = true;
  try {
    const res = await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: usernameInput.value }),
    });
    const data = await res.json();
    if (!data.ok) {
      showRegisterError(data.error || 'Could not register.');
      return;
    }
    setCreds(data.username, data.token);
    usernameInput.value = '';
    connect();
  } catch {
    showRegisterError('Network error — is the server running?');
  } finally {
    registerBtn.disabled = false;
  }
});

logoutBtn.addEventListener('click', () => {
  intentionalClose = true;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  try {
    ws?.close();
  } catch {
    /* ignore */
  }
  ws = null;
  clearCreds();
  seenIds.clear();
  messagesEl.replaceChildren();
  showWelcome();
  showRegisterError('');
});

onlineToggle.addEventListener('click', () => {
  const open = sidebar.hasAttribute('hidden');
  if (open) sidebar.removeAttribute('hidden');
  else sidebar.setAttribute('hidden', '');
  onlineToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
});

/* —— Boot —— */
if (getCreds()) {
  connect();
} else {
  showWelcome();
  usernameInput.focus();
}

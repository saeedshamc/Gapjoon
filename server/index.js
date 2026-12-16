import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { ChatStore } from './store.js';
import { UserStore } from './users.js';
import { ChatHub } from './hub.js';
import { printLanUrls } from './lan.js';
import { validateUsername } from './validation.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

function parseArgs(argv) {
  const out = { port: undefined, data: undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--port' && argv[i + 1]) {
      out.port = Number(argv[++i]);
    } else if (a.startsWith('--port=')) {
      out.port = Number(a.slice('--port='.length));
    } else if (a === '--data' && argv[i + 1]) {
      out.data = argv[++i];
    } else if (a.startsWith('--data=')) {
      out.data = a.slice('--data='.length);
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const PORT = Number(process.env.PORT || args.port || 3000);
const DATA_DIR = path.resolve(
  process.env.DATA_DIR || args.data || path.join(ROOT, 'data')
);

if (!Number.isFinite(PORT) || PORT < 1 || PORT > 65535) {
  console.error('Invalid PORT');
  process.exit(1);
}

const store = new ChatStore(DATA_DIR);
const users = new UserStore(DATA_DIR);
store.load();
users.load();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));

const publicDir = path.join(ROOT, 'public');
app.use(express.static(publicDir, { index: 'index.html', fallthrough: true }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: 'gapjoon' });
});

app.post('/api/register', (req, res) => {
  const result = users.register(req.body?.username);
  if (!result.ok) {
    res.status(400).json({ ok: false, error: result.error });
    return;
  }
  res.json({
    ok: true,
    username: result.username,
    token: result.token,
  });
});

app.post('/api/login', (req, res) => {
  const result = users.login(req.body?.username, req.body?.token);
  if (!result.ok) {
    res.status(401).json({ ok: false, error: result.error });
    return;
  }
  res.json({ ok: true, username: result.username });
});

app.post('/api/check-username', (req, res) => {
  const v = validateUsername(req.body?.username);
  if (!v.ok) {
    res.json({ ok: false, available: false, error: v.error });
    return;
  }
  const taken = users.isTaken(v.username);
  res.json({
    ok: true,
    available: !taken,
    error: taken ? 'That username is already taken.' : null,
  });
});

// SPA-ish fallback for unknown paths (still serve index for refresh)
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
    next();
    return;
  }
  res.sendFile(path.join(publicDir, 'index.html'));
});

const server = http.createServer(app);
const hub = new ChatHub(server, { store, users });

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\nReceived ${signal}, flushing and shutting down…`);
  try {
    store.flush();
    users.saveSync();
  } catch (err) {
    console.error('Flush error:', err.message);
  }
  hub.close();
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

server.listen(PORT, '0.0.0.0', () => {
  printLanUrls(PORT);
  console.log(`  Data directory: ${DATA_DIR}`);
  console.log('');
});

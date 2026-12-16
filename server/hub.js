import { WebSocketServer } from 'ws';
import { randomUUID } from 'node:crypto';
import { RateLimiter } from './rateLimit.js';
import { validateMessageText, LIMITS } from './validation.js';

/**
 * WebSocket chat hub: auth, broadcast, history, presence, heartbeats.
 */
export class ChatHub {
  /**
   * @param {import('node:http').Server} server
   * @param {{ store: import('./store.js').ChatStore, users: import('./users.js').UserStore }} deps
   */
  constructor(server, deps) {
    this.store = deps.store;
    this.users = deps.users;
    this.rateLimiter = new RateLimiter({ limit: 10, windowMs: 5000 });

    /** @type {Map<import('ws').WebSocket, { id: string, username: string | null, alive: boolean }>} */
    this.clients = new Map();

    this.wss = new WebSocketServer({
      server,
      path: '/ws',
      maxPayload: LIMITS.WS_MAX_PAYLOAD,
    });

    this.wss.on('connection', (ws) => this.onConnection(ws));

    this._heartbeat = setInterval(() => this.pingAll(), 30000);
    if (typeof this._heartbeat.unref === 'function') {
      this._heartbeat.unref();
    }
  }

  onConnection(ws) {
    const id = randomUUID();
    this.clients.set(ws, { id, username: null, alive: true });

    ws.on('pong', () => {
      const c = this.clients.get(ws);
      if (c) c.alive = true;
    });

    ws.on('message', (data, isBinary) => {
      this.onMessage(ws, data, isBinary);
    });

    ws.on('close', () => this.onClose(ws));
    ws.on('error', () => {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    });

    this.send(ws, { type: 'hello', needAuth: true });
  }

  /**
   * @param {import('ws').WebSocket} ws
   * @param {import('ws').RawData} data
   * @param {boolean} isBinary
   */
  onMessage(ws, data, isBinary) {
    if (isBinary) {
      this.send(ws, { type: 'error', error: 'Binary frames are not supported.' });
      return;
    }

    let text;
    try {
      text = typeof data === 'string' ? data : data.toString('utf8');
    } catch {
      this.send(ws, { type: 'error', error: 'Invalid frame encoding.' });
      return;
    }

    if (text.length > LIMITS.WS_MAX_PAYLOAD) {
      this.send(ws, { type: 'error', error: 'Payload too large.' });
      return;
    }

    let msg;
    try {
      msg = JSON.parse(text);
    } catch {
      this.send(ws, { type: 'error', error: 'Invalid JSON.' });
      return;
    }

    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
      this.send(ws, { type: 'error', error: 'Missing message type.' });
      return;
    }

    const client = this.clients.get(ws);
    if (!client) return;

    switch (msg.type) {
      case 'auth':
        this.handleAuth(ws, client, msg);
        break;
      case 'chat':
        this.handleChat(ws, client, msg);
        break;
      case 'history':
        this.handleHistory(ws, client, msg);
        break;
      case 'ping':
        this.send(ws, { type: 'pong', t: Date.now() });
        break;
      default:
        this.send(ws, { type: 'error', error: `Unknown type: ${msg.type}` });
    }
  }

  handleAuth(ws, client, msg) {
    if (client.username) {
      this.send(ws, { type: 'error', error: 'Already authenticated.' });
      return;
    }

    const result = this.users.login(msg.username, msg.token);
    if (!result.ok) {
      this.send(ws, { type: 'auth_error', error: result.error });
      return;
    }

    // One live connection per username: drop older sockets
    for (const [otherWs, other] of this.clients) {
      if (other.username === result.username && otherWs !== ws) {
        this.send(otherWs, {
          type: 'error',
          error: 'Logged in from another tab.',
        });
        try {
          otherWs.close(4000, 'replaced');
        } catch {
          /* ignore */
        }
      }
    }

    client.username = result.username;

    const page = this.store.getPage({ limit: LIMITS.HISTORY_PAGE });
    this.send(ws, {
      type: 'welcome',
      username: result.username,
      messages: page.messages,
      hasMore: page.hasMore,
      online: this.onlineUsernames(),
    });

    this.broadcast(
      {
        type: 'system',
        kind: 'join',
        username: result.username,
        ts: Date.now(),
        online: this.onlineUsernames(),
      },
      ws
    );

    this.broadcastPresence();
  }

  handleChat(ws, client, msg) {
    if (!client.username) {
      this.send(ws, { type: 'error', error: 'Not authenticated.' });
      return;
    }

    if (!this.rateLimiter.allow(client.id)) {
      this.send(ws, {
        type: 'error',
        error: 'Slow down — too many messages.',
      });
      return;
    }

    const v = validateMessageText(msg.text);
    if (!v.ok) {
      this.send(ws, { type: 'error', error: v.error });
      return;
    }

    const saved = this.store.addMessage({
      username: client.username,
      text: v.text,
    });

    this.broadcast({
      type: 'chat',
      message: saved,
    });
  }

  handleHistory(ws, client, msg) {
    if (!client.username) {
      this.send(ws, { type: 'error', error: 'Not authenticated.' });
      return;
    }

    const beforeTs =
      typeof msg.beforeTs === 'number' ? msg.beforeTs : undefined;
    const page = this.store.getPage({
      beforeTs,
      limit: LIMITS.HISTORY_PAGE,
    });
    this.send(ws, {
      type: 'history',
      messages: page.messages,
      hasMore: page.hasMore,
    });
  }

  onClose(ws) {
    const client = this.clients.get(ws);
    this.clients.delete(ws);
    this.rateLimiter.clear(client?.id ?? '');

    if (client?.username) {
      // If another socket still holds this username, do not announce leave
      const stillOnline = [...this.clients.values()].some(
        (c) => c.username === client.username
      );
      if (!stillOnline) {
        this.broadcast({
          type: 'system',
          kind: 'leave',
          username: client.username,
          ts: Date.now(),
          online: this.onlineUsernames(),
        });
        this.broadcastPresence();
      }
    }
  }

  onlineUsernames() {
    const set = new Set();
    for (const c of this.clients.values()) {
      if (c.username) set.add(c.username);
    }
    return [...set].sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' })
    );
  }

  broadcastPresence() {
    this.broadcast({
      type: 'presence',
      online: this.onlineUsernames(),
    });
  }

  /**
   * @param {object} payload
   * @param {import('ws').WebSocket} [except]
   */
  broadcast(payload, except) {
    const raw = JSON.stringify(payload);
    for (const [ws, client] of this.clients) {
      if (ws === except) continue;
      if (!client.username && payload.type !== 'system') continue;
      // System join/leave: only to authenticated peers
      if (payload.type === 'system' && !client.username) continue;
      if (ws.readyState === ws.OPEN) {
        ws.send(raw);
      }
    }
  }

  /** @param {import('ws').WebSocket} ws */
  send(ws, payload) {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  pingAll() {
    for (const [ws, client] of this.clients) {
      if (!client.alive) {
        try {
          ws.terminate();
        } catch {
          /* ignore */
        }
        continue;
      }
      client.alive = false;
      try {
        ws.ping();
      } catch {
        /* ignore */
      }
    }
  }

  close() {
    clearInterval(this._heartbeat);
    for (const ws of this.clients.keys()) {
      try {
        ws.close(1001, 'server shutting down');
      } catch {
        /* ignore */
      }
    }
    this.wss.close();
  }
}

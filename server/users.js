import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  normalizeUsernameKey,
  validateUsername,
} from './validation.js';

function hashToken(token) {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function safeEqualHex(a, b) {
  try {
    const ba = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    if (ba.length !== bb.length) return false;
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

/**
 * Persistent user registry: username + token hash in users.json.
 */
export class UserStore {
  /**
   * @param {string} dataDir
   * @param {{ logger?: Console }} [opts]
   */
  constructor(dataDir, opts = {}) {
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, 'users.json');
    this.log = opts.logger ?? console;
    /** @type {Array<{ username: string, tokenHash: string, createdAt: number }>} */
    this.users = [];
  }

  ensureDir() {
    fs.mkdirSync(this.dataDir, { recursive: true });
  }

  load() {
    this.ensureDir();
    if (!fs.existsSync(this.filePath)) {
      this.users = [];
      return;
    }
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      if (!raw.trim()) {
        this.users = [];
        return;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('users.json root is not an array');
      this.users = parsed.filter(
        (u) =>
          u &&
          typeof u.username === 'string' &&
          typeof u.tokenHash === 'string' &&
          typeof u.createdAt === 'number'
      );
    } catch (err) {
      const backup = `${this.filePath}.corrupt.${Date.now()}.bak`;
      try {
        fs.copyFileSync(this.filePath, backup);
        this.log.error(
          `[users] Corrupted users.json backed up to ${backup}: ${err.message}`
        );
      } catch (copyErr) {
        this.log.error(
          `[users] Corrupted users.json: ${err.message}; backup failed: ${copyErr.message}`
        );
      }
      this.users = [];
    }
  }

  saveSync() {
    this.ensureDir();
    const tmp = path.join(
      this.dataDir,
      `.users.${process.pid}.${Date.now()}.tmp`
    );
    fs.writeFileSync(tmp, JSON.stringify(this.users, null, 0), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  /**
   * Case-insensitive + Persian/Arabic variant uniqueness.
   * @param {string} username
   */
  isTaken(username) {
    const key = normalizeUsernameKey(username);
    return this.users.some((u) => normalizeUsernameKey(u.username) === key);
  }

  findByUsername(username) {
    const key = normalizeUsernameKey(username);
    return this.users.find((u) => normalizeUsernameKey(u.username) === key);
  }

  /**
   * @param {unknown} rawUsername
   * @returns {{ ok: true, username: string, token: string } | { ok: false, error: string }}
   */
  register(rawUsername) {
    const v = validateUsername(rawUsername);
    if (!v.ok) return v;

    if (this.isTaken(v.username)) {
      return { ok: false, error: 'That username is already taken.' };
    }

    const token = randomBytes(32).toString('base64url');
    const record = {
      username: v.username,
      tokenHash: hashToken(token),
      createdAt: Date.now(),
    };
    this.users.push(record);
    this.saveSync();
    return { ok: true, username: v.username, token };
  }

  /**
   * @param {unknown} rawUsername
   * @param {unknown} rawToken
   * @returns {{ ok: true, username: string } | { ok: false, error: string }}
   */
  login(rawUsername, rawToken) {
    if (typeof rawUsername !== 'string' || typeof rawToken !== 'string') {
      return { ok: false, error: 'Invalid credentials.' };
    }
    const v = validateUsername(rawUsername);
    if (!v.ok) return { ok: false, error: 'Invalid credentials.' };

    const user = this.findByUsername(v.username);
    if (!user) return { ok: false, error: 'Invalid credentials.' };

    const incoming = hashToken(rawToken);
    if (!safeEqualHex(user.tokenHash, incoming)) {
      return { ok: false, error: 'Invalid credentials.' };
    }

    // Return the stored display form of the username
    return { ok: true, username: user.username };
  }
}

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

/**
 * Atomic JSON chat store: one file, debounced writes, corrupted-file recovery.
 */
export class ChatStore {
  /**
   * @param {string} dataDir
   * @param {{ debounceMs?: number, logger?: Console }} [opts]
   */
  constructor(dataDir, opts = {}) {
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, 'chat.json');
    this.debounceMs = opts.debounceMs ?? 400;
    this.log = opts.logger ?? console;
    /** @type {Array<{ id: string, username: string, text: string, ts: number }>} */
    this.messages = [];
    /** @type {ReturnType<typeof setTimeout> | null} */
    this._timer = null;
    this._dirty = false;
  }

  ensureDir() {
    fs.mkdirSync(this.dataDir, { recursive: true });
  }

  load() {
    this.ensureDir();
    if (!fs.existsSync(this.filePath)) {
      this.messages = [];
      return;
    }

    let raw;
    try {
      raw = fs.readFileSync(this.filePath, 'utf8');
    } catch (err) {
      this.log.error('[store] Failed to read chat.json:', err.message);
      this.messages = [];
      return;
    }

    if (!raw.trim()) {
      this.messages = [];
      return;
    }

    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        throw new Error('chat.json root is not an array');
      }
      this.messages = parsed.filter(
        (m) =>
          m &&
          typeof m.id === 'string' &&
          typeof m.username === 'string' &&
          typeof m.text === 'string' &&
          typeof m.ts === 'number'
      );
    } catch (err) {
      const backup = `${this.filePath}.corrupt.${Date.now()}.bak`;
      try {
        fs.copyFileSync(this.filePath, backup);
        this.log.error(
          `[store] Corrupted chat.json backed up to ${backup}: ${err.message}`
        );
      } catch (copyErr) {
        this.log.error(
          `[store] Corrupted chat.json and backup failed: ${err.message}; ${copyErr.message}`
        );
      }
      this.messages = [];
    }
  }

  /**
   * Write atomically: temp file in same directory, then rename.
   */
  saveSync() {
    this.ensureDir();
    const tmp = path.join(
      this.dataDir,
      `.chat.${process.pid}.${Date.now()}.tmp`
    );
    const json = JSON.stringify(this.messages, null, 0);
    fs.writeFileSync(tmp, json, 'utf8');
    fs.renameSync(tmp, this.filePath);
    this._dirty = false;
  }

  scheduleSave() {
    this._dirty = true;
    if (this._timer) return;
    this._timer = setTimeout(() => {
      this._timer = null;
      if (this._dirty) {
        try {
          this.saveSync();
        } catch (err) {
          this.log.error('[store] Failed to save chat.json:', err.message);
        }
      }
    }, this.debounceMs);
    // Don't keep the process alive solely for debounce
    if (typeof this._timer.unref === 'function') {
      this._timer.unref();
    }
  }

  flush() {
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
    }
    if (this._dirty) {
      this.saveSync();
    }
  }

  /**
   * @param {{ username: string, text: string }} input
   */
  addMessage(input) {
    const msg = {
      id: randomUUID(),
      username: input.username,
      text: input.text,
      ts: Date.now(),
    };
    this.messages.push(msg);
    this.scheduleSave();
    return msg;
  }

  /**
   * Newest-first page for history. Returns messages in chronological order.
   * @param {{ beforeTs?: number, limit?: number }} [opts]
   */
  getPage(opts = {}) {
    const limit = opts.limit ?? 200;
    const beforeTs = opts.beforeTs;
    let list = this.messages;
    if (typeof beforeTs === 'number') {
      list = list.filter((m) => m.ts < beforeTs);
    }
    const slice = list.slice(-limit);
    const hasMore = list.length > slice.length;
    return { messages: slice, hasMore };
  }

  /** @returns {number} */
  get length() {
    return this.messages.length;
  }
}

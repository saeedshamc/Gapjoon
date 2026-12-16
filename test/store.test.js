import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ChatStore } from '../server/store.js';

describe('ChatStore', () => {
  /** @type {string} */
  let dir;
  /** @type {ChatStore} */
  let store;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gapjoon-store-'));
    store = new ChatStore(dir, { debounceMs: 10, logger: { error() {}, log() {} } });
    store.load();
  });

  afterEach(() => {
    store.flush();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('loads empty when file missing', () => {
    assert.equal(store.length, 0);
  });

  it('adds messages and persists atomically', async () => {
    const m = store.addMessage({ username: 'Ali', text: 'سلام' });
    assert.ok(m.id);
    assert.equal(m.text, 'سلام');
    store.flush();
    const raw = fs.readFileSync(path.join(dir, 'chat.json'), 'utf8');
    const parsed = JSON.parse(raw);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].username, 'Ali');

    const again = new ChatStore(dir, { logger: { error() {}, log() {} } });
    again.load();
    assert.equal(again.length, 1);
  });

  it('recovers from corrupted file', () => {
    fs.writeFileSync(path.join(dir, 'chat.json'), '{not-json', 'utf8');
    store.load();
    assert.equal(store.length, 0);
    const backups = fs.readdirSync(dir).filter((f) => f.includes('.corrupt.'));
    assert.ok(backups.length >= 1);
  });

  it('paginates newest-first pages in chronological order', () => {
    for (let i = 0; i < 5; i++) {
      store.messages.push({
        id: String(i),
        username: 'u',
        text: String(i),
        ts: 1000 + i,
      });
    }
    const page = store.getPage({ limit: 2 });
    assert.deepEqual(
      page.messages.map((m) => m.text),
      ['3', '4']
    );
    assert.equal(page.hasMore, true);

    const older = store.getPage({ limit: 2, beforeTs: page.messages[0].ts });
    assert.deepEqual(
      older.messages.map((m) => m.text),
      ['1', '2']
    );
    assert.equal(older.hasMore, true);

    const oldest = store.getPage({ limit: 2, beforeTs: older.messages[0].ts });
    assert.deepEqual(
      oldest.messages.map((m) => m.text),
      ['0']
    );
    assert.equal(oldest.hasMore, false);
  });
});

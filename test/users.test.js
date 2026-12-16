import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { UserStore } from '../server/users.js';

describe('UserStore uniqueness', () => {
  /** @type {string} */
  let dir;
  /** @type {UserStore} */
  let users;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gapjoon-users-'));
    users = new UserStore(dir, { logger: { error() {}, log() {} } });
    users.load();
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('rejects duplicate ignoring case', () => {
    const a = users.register('Sara');
    assert.equal(a.ok, true);
    const b = users.register('sara');
    assert.equal(b.ok, false);
  });

  it('rejects Arabic/Persian Yeh variants as the same name', () => {
    const a = users.register('علی');
    assert.equal(a.ok, true);
    // Force Arabic Yeh in "علي"
    const arabic = 'علي';
    const b = users.register(arabic);
    assert.equal(b.ok, false);
  });

  it('login succeeds with token and fails with wrong token', () => {
    const reg = users.register('Mina');
    assert.equal(reg.ok, true);
    const ok = users.login('Mina', reg.token);
    assert.equal(ok.ok, true);
    assert.equal(ok.username, 'Mina');
    const bad = users.login('Mina', 'wrong');
    assert.equal(bad.ok, false);
  });

  it('persists users to disk', () => {
    const reg = users.register('Bob');
    assert.equal(reg.ok, true);
    const again = new UserStore(dir, { logger: { error() {}, log() {} } });
    again.load();
    const login = again.login('Bob', reg.token);
    assert.equal(login.ok, true);
    const disk = JSON.parse(fs.readFileSync(path.join(dir, 'users.json'), 'utf8'));
    assert.equal(disk[0].tokenHash.includes(reg.token), false);
  });
});

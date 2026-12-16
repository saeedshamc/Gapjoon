import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RateLimiter } from '../server/rateLimit.js';

describe('RateLimiter', () => {
  it('allows up to limit within window', () => {
    const rl = new RateLimiter({ limit: 3, windowMs: 1000 });
    const t0 = 1_000_000;
    assert.equal(rl.allow('a', t0), true);
    assert.equal(rl.allow('a', t0 + 1), true);
    assert.equal(rl.allow('a', t0 + 2), true);
    assert.equal(rl.allow('a', t0 + 3), false);
  });

  it('resets after window', () => {
    const rl = new RateLimiter({ limit: 2, windowMs: 100 });
    const t0 = 1_000_000;
    assert.equal(rl.allow('b', t0), true);
    assert.equal(rl.allow('b', t0 + 10), true);
    assert.equal(rl.allow('b', t0 + 20), false);
    assert.equal(rl.allow('b', t0 + 110), true);
  });

  it('tracks keys independently', () => {
    const rl = new RateLimiter({ limit: 1, windowMs: 1000 });
    assert.equal(rl.allow('x', 1), true);
    assert.equal(rl.allow('y', 1), true);
    assert.equal(rl.allow('x', 2), false);
  });

  it('clear removes state', () => {
    const rl = new RateLimiter({ limit: 1, windowMs: 1000 });
    assert.equal(rl.allow('z', 1), true);
    rl.clear('z');
    assert.equal(rl.allow('z', 2), true);
  });
});

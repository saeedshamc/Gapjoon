/**
 * Simple sliding-window rate limiter per connection (or any key).
 */

export class RateLimiter {
  /**
   * @param {{ limit?: number, windowMs?: number }} [opts]
   */
  constructor(opts = {}) {
    this.limit = opts.limit ?? 10;
    this.windowMs = opts.windowMs ?? 5000;
    /** @type {Map<string, number[]>} */
    this.hits = new Map();
  }

  /**
   * @param {string} key
   * @param {number} [now]
   * @returns {boolean} true if allowed
   */
  allow(key, now = Date.now()) {
    const windowStart = now - this.windowMs;
    let times = this.hits.get(key);
    if (!times) {
      times = [];
      this.hits.set(key, times);
    }
    // Drop timestamps outside the window
    while (times.length > 0 && times[0] <= windowStart) {
      times.shift();
    }
    if (times.length >= this.limit) {
      return false;
    }
    times.push(now);
    return true;
  }

  /** Remove state for a closed connection. */
  clear(key) {
    this.hits.delete(key);
  }
}

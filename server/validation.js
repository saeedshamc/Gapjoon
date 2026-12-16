/**
 * Username validation and normalization for Gapjoon.
 * Normalization is for comparison / uniqueness only — display names keep their original form.
 */

const USERNAME_MIN = 2;
const USERNAME_MAX = 24;

/** Allowed: Unicode letters, digits, underscore, dot, dash, space, and ZWNJ (U+200C). */
const USERNAME_RE =
  /^(?=.*[\p{L}\p{N}])[\p{L}\p{N}_\-. \u200C]+$/u;

/**
 * Characters that must not appear: control chars and most format/invisible chars.
 * ZWNJ (U+200C) is explicitly allowed for Persian names.
 */
function hasDisallowedInvisible(str) {
  for (const ch of str) {
    const cp = ch.codePointAt(0);
    // C0 / C1 controls and DEL
    if (cp <= 0x1f || (cp >= 0x7f && cp <= 0x9f)) return true;
    // Soft hyphen
    if (cp === 0xad) return true;
    // Zero-width / format chars except ZWNJ
    if (
      cp === 0x200b || // ZWSP
      cp === 0x200d || // ZWJ
      cp === 0x200e || // LRM
      cp === 0x200f || // RLM
      cp === 0x2060 || // word joiner
      cp === 0xfeff || // BOM / ZWNBSP
      (cp >= 0x202a && cp <= 0x202e) || // bidi embedding overrides
      (cp >= 0x2066 && cp <= 0x2069) // bidi isolates
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Normalize for case-insensitive uniqueness:
 * NFC + Persian/Arabic Yeh/Kaf variants + lowercase.
 */
export function normalizeUsernameKey(name) {
  return name
    .normalize('NFC')
    .replace(/\u064A/g, '\u06CC') // Arabic Yeh -> Persian Yeh
    .replace(/\u0643/g, '\u06A9') // Arabic Kaf -> Persian Kaf
    .toLocaleLowerCase('en-US');
}

/**
 * @param {unknown} raw
 * @returns {{ ok: true, username: string } | { ok: false, error: string }}
 */
export function validateUsername(raw) {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Username must be a string.' };
  }

  const username = raw.trim();

  if (username.length < USERNAME_MIN || username.length > USERNAME_MAX) {
    return {
      ok: false,
      error: `Username must be ${USERNAME_MIN}–${USERNAME_MAX} characters.`,
    };
  }

  if (hasDisallowedInvisible(username)) {
    return {
      ok: false,
      error: 'Username contains disallowed control or invisible characters.',
    };
  }

  if (!USERNAME_RE.test(username)) {
    return {
      ok: false,
      error:
        'Use letters, digits, spaces, underscore, dot, or dash (Persian and English OK).',
    };
  }

  return { ok: true, username };
}

/**
 * @param {unknown} raw
 * @returns {{ ok: true, text: string } | { ok: false, error: string }}
 */
export function validateMessageText(raw) {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Message must be a string.' };
  }
  if (raw.length > 4000) {
    return { ok: false, error: 'Message is too long (max 4000 characters).' };
  }
  if (raw.trim().length === 0) {
    return { ok: false, error: 'Message cannot be empty.' };
  }
  // Do not alter message text (including ZWNJ).
  return { ok: true, text: raw };
}

export const LIMITS = {
  USERNAME_MIN,
  USERNAME_MAX,
  MESSAGE_MAX: 4000,
  WS_MAX_PAYLOAD: 64 * 1024,
  HISTORY_PAGE: 200,
};

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateUsername,
  validateMessageText,
  normalizeUsernameKey,
} from '../server/validation.js';

describe('validateUsername', () => {
  it('accepts Persian and English names', () => {
    assert.equal(validateUsername('سارا').ok, true);
    assert.equal(validateUsername('Alex').ok, true);
    assert.equal(validateUsername('علی_رضا').ok, true);
    assert.equal(validateUsername('user.name').ok, true);
    assert.equal(validateUsername('a-b').ok, true);
  });

  it('allows ZWNJ inside Persian names', () => {
    const name = 'می‌خواهم'; // contains U+200C
    const r = validateUsername(name);
    assert.equal(r.ok, true);
    assert.equal(r.username.includes('\u200C'), true);
  });

  it('trims and enforces length', () => {
    assert.equal(validateUsername(' a ').ok, false);
    assert.equal(validateUsername('ab').ok, true);
    assert.equal(validateUsername('x'.repeat(24)).ok, true);
    assert.equal(validateUsername('x'.repeat(25)).ok, false);
    assert.equal(validateUsername('  ').ok, false);
  });

  it('rejects control and invisible characters (except ZWNJ)', () => {
    assert.equal(validateUsername('ab\u0000').ok, false);
    assert.equal(validateUsername('ab\u200B').ok, false);
    assert.equal(validateUsername('ab\u200D').ok, false);
    assert.equal(validateUsername('ab\u202E').ok, false);
  });

  it('rejects empty or non-string', () => {
    assert.equal(validateUsername('').ok, false);
    assert.equal(validateUsername(null).ok, false);
    assert.equal(validateUsername(12).ok, false);
  });
});

describe('normalizeUsernameKey', () => {
  it('is case-insensitive', () => {
    assert.equal(normalizeUsernameKey('Alex'), normalizeUsernameKey('alex'));
    assert.equal(normalizeUsernameKey('ALI'), normalizeUsernameKey('ali'));
  });

  it('maps Arabic Yeh/Kaf to Persian for comparison', () => {
    // Arabic Yeh U+064A vs Persian Yeh U+06CC
    const arabicYeh = 'علي'; // ي is often Arabic Yeh in this spelling
    const persianYeh = 'علی';
    assert.equal(
      normalizeUsernameKey(arabicYeh),
      normalizeUsernameKey(persianYeh)
    );
    // Arabic Kaf U+0643 vs Persian Kaf U+06A9
    assert.equal(normalizeUsernameKey('كتاب'), normalizeUsernameKey('کتاب'));
  });

  it('uses NFC', () => {
    const composed = 'é';
    const decomposed = 'e\u0301';
    assert.equal(normalizeUsernameKey(composed), normalizeUsernameKey(decomposed));
  });
});

describe('validateMessageText', () => {
  it('rejects empty / whitespace-only', () => {
    assert.equal(validateMessageText('').ok, false);
    assert.equal(validateMessageText('   \n\t').ok, false);
  });

  it('preserves ZWNJ and does not alter text', () => {
    const t = 'سلام می‌کنم hello';
    const r = validateMessageText(t);
    assert.equal(r.ok, true);
    assert.equal(r.text, t);
  });

  it('enforces max length', () => {
    assert.equal(validateMessageText('x'.repeat(4000)).ok, true);
    assert.equal(validateMessageText('x'.repeat(4001)).ok, false);
  });
});

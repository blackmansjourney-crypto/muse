import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCode, normalizeCode, findGuests, cleanUrl, CODE_LETTERS, CODE_DIGITS } from '../../lib/rules.js';

test('guest codes are two letters then two numbers, with no look-alike characters', () => {
  let i = 0;
  const rand = (n) => (i++ * 7) % n;
  for (let k = 0; k < 200; k++) {
    const c = makeCode(rand);
    assert.match(c, /^[A-Z]{2}[2-9]{2}$/);
    assert.ok(!/[IOQ01]/.test(c));
  }
  assert.ok(!CODE_LETTERS.includes('O') && !CODE_DIGITS.includes('0'));
});

test('typed codes are tidied before matching', () => {
  assert.equal(normalizeCode(' km-48 '), 'KM48');
  assert.equal(normalizeCode(''), '');
});

test('find puts the exact code first, then names that start with what was typed', () => {
  const rows = [
    { id: 1, code: 'KM48', name: 'Maya Brooks' },
    { id: 2, code: 'TR27', name: 'Marcus Lee' },
    { id: 3, code: 'B7', name: 'Will' },
  ];
  assert.deepEqual(findGuests(rows, 'km48').map((r) => r.id), [1]);
  assert.deepEqual(findGuests(rows, 'ma').map((r) => r.id), [1, 2]);
  assert.deepEqual(findGuests(rows, 'lee').map((r) => r.id), [2]);
  assert.deepEqual(findGuests(rows, 'b7').map((r) => r.id), [3]);
  assert.deepEqual(findGuests(rows, '  '), []);
});

test('work links accept a site, a full link or an Instagram handle, and refuse anything else', () => {
  assert.equal(cleanUrl('instagram.com/xavier'), 'https://instagram.com/xavier');
  assert.equal(cleanUrl('@studio.snow'), 'https://instagram.com/studio.snow');
  assert.equal(cleanUrl('https://atcheofficial.com/work'), 'https://atcheofficial.com/work');
  assert.equal(cleanUrl('javascript:alert(1)'), null);
  assert.equal(cleanUrl('not a link'), null);
  assert.equal(cleanUrl(''), null);
});

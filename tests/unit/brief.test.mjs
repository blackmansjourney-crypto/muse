import { test } from 'node:test';
import assert from 'node:assert/strict';
import { briefType, cleanAnswers, briefText } from '../../lib/brief.js';

test('unknown type falls back to venue', () => {
  assert.equal(briefType('dj'), 'dj');
  assert.equal(briefType('nope'), 'venue');
  assert.equal(briefType(undefined), 'venue');
});
test('answers keep only known, non-empty questions', () => {
  assert.deepEqual(cleanAnswers('dj', { who: '  DJ X ', evil: 'x', goal: '   ' }), { who: 'DJ X' });
  assert.equal(cleanAnswers('dj', { goal: '' }), null);
  assert.equal(cleanAnswers('dj', null), null);
  assert.equal(cleanAnswers('dj', { who: 'a'.repeat(5000) }).who.length, 2000);
});
test('paste text lists every question in order', () => {
  const t = briefText('private', { who: 'Ana' }, { name: 'Ana', contact: 'ana@x.com' });
  assert.match(t, /^Name: Ana\nContact: ana@x.com/);
  assert.match(t, /1\. Your name and best number\nAna/);
  assert.match(t, /2\. .*\n\(no answer\)/);
});

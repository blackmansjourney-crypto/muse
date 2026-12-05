import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanTip, entitlement, packageLabel } from '../../lib/rules.js';

test('tips are whole dollars from $1 to $100', () => {
  assert.equal(cleanTip(500), 500);
  assert.equal(cleanTip('1000'), 1000);
  assert.equal(cleanTip(549), 500);
  assert.equal(cleanTip(50), 0);
  assert.equal(cleanTip(-500), 0);
  assert.equal(cleanTip('abc'), 0);
  assert.equal(cleanTip(99999), 10000);
  assert.equal(packageLabel('tip'), 'Tip');
});

test('a tip on its own never unlocks photos', () => {
  const venue = { pricing_mode: 'guest_pays' };
  const e = entitlement(venue, [{ status: 'paid', package: 'tip', photo_ids: [], tip: 500, amount: 0 }]);
  assert.equal(e.hasAll, false);
  assert.equal(e.credits, 0);
  assert.equal(e.unlocked.size, 0);
});

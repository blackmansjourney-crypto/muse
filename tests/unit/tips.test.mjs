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

// Count-aware offers: the price shown fits how many photos the guest has.
import { offerFor, checkoutPackage } from '../../lib/rules.js';
{
  const prices = { one: 800, three: 1800, all: 3500 };
  const t = (o, pkg, price, label) => test(`offer: ${label}`, () => { assert.equal(o.pkg, pkg); assert.equal(o.price, price); });
  t(offerFor({ picked: 0, locked: 1, prices }), 'one', 800, 'one photo, nothing picked is $8');
  t(offerFor({ picked: 0, locked: 2, prices }), 'three', 1800, 'two photos is the three-photo price');
  t(offerFor({ picked: 0, locked: 3, prices }), 'three', 1800, 'three photos is $18');
  t(offerFor({ picked: 0, locked: 6, prices }), 'all', 3500, 'six photos, nothing picked is the whole night');
  t(offerFor({ picked: 1, locked: 6, prices }), 'one', 800, 'one pick of six is $8');
  t(offerFor({ picked: 4, locked: 6, prices }), 'all', 3500, 'four picks is the whole night');
  t(offerFor({ picked: 0, locked: 2, prices: { one: 800, three: 3500, all: 3000 } }), 'all', 3000, 'never dearer than the whole night');
  test('offer: auto buys the photos that are there', () => { const o = offerFor({ picked: 0, locked: 1, prices }); assert.equal(o.auto, true); assert.equal(o.count, 1); });
  const v = { price_one: 800, price_three: 1800, price_all: 3500 };
  test('checkout package matches the pick count', () => {
    assert.equal(checkoutPackage(v, 1, false), 'one');
    assert.equal(checkoutPackage(v, 2, false), 'three');
    assert.equal(checkoutPackage(v, 5, false), 'all');
    assert.equal(checkoutPackage(v, 0, false), 'all');
    assert.equal(checkoutPackage(v, 1, true), 'all');
    assert.equal(checkoutPackage({ ...v, price_three: 4000 }, 2, false), 'all');
  });
}

import { splitShares } from '../../lib/rules.js';
test('split shares add up, odd cents to the first share', () => {
  assert.deepEqual(splitShares(1800, 2), [900, 900]);
  assert.deepEqual(splitShares(3500, 3), [1168, 1166, 1166]);
  assert.deepEqual(splitShares(800, 4), [200, 200, 200, 200]);
  assert.equal(splitShares(3500, 9).length, 4);
  for (const w of [2, 3, 4]) assert.equal(splitShares(3500, w).reduce((a, b) => a + b, 0), 3500);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { packageFor, priceOf, packageLabel, entitlement, ordered, clean, cleanPhone, cleanEmail, CAP } from '../../lib/rules.js';

const venue = { pricing_mode: 'guest_pays', price_one: 800, price_three: 1800, price_all: 3500 };
const paid = (pkg, ids = []) => ({ status: 'paid', package: pkg, photo_ids: ids });

test('picks map to the right package', () => {
  assert.equal(packageFor(0), 'one');
  assert.equal(packageFor(1), 'one');
  assert.equal(packageFor(2), 'three');
  assert.equal(packageFor(3), 'three');
  assert.equal(packageFor(4), 'all');
  assert.equal(packageFor(40), 'all');
});

test('prices come from the venue: $8 / $18 / $35', () => {
  assert.equal(priceOf(venue, 'one'), 800);
  assert.equal(priceOf(venue, 'three'), 1800);
  assert.equal(priceOf(venue, 'all'), 3500);
  assert.equal(priceOf({ ...venue, price_one: 1000 }, 'one'), 1000);
});

test('every package has a label a guest sees at checkout', () => {
  for (const p of ['one', 'three', 'all']) assert.ok(packageLabel(p).length > 3);
});

test('a guest who has not paid owns nothing', () => {
  const e = entitlement(venue, []);
  assert.equal(e.hasAll, false);
  assert.equal(e.comped, false);
  assert.equal(e.credits, 0);
  assert.equal(e.unlocked.size, 0);
  assert.equal(e.paidAny, false);
});

test('pending and refunded purchases unlock nothing', () => {
  const e = entitlement(venue, [
    { status: 'pending', package: 'all', photo_ids: [] },
    { status: 'refunded', package: 'three', photo_ids: ['a', 'b'] },
  ]);
  assert.equal(e.hasAll, false);
  assert.equal(e.unlocked.size, 0);
  assert.equal(e.credits, 0);
  assert.equal(e.paidAny, false);
});

test('buying specific photos unlocks exactly those photos', () => {
  const e = entitlement(venue, [paid('three', ['a', 'b', 'c'])]);
  assert.deepEqual([...e.unlocked].sort(), ['a', 'b', 'c']);
  assert.equal(e.hasAll, false);
  assert.equal(e.credits, 0);
});

test('a pre-paid package becomes picks to use later', () => {
  assert.equal(entitlement(venue, [paid('three')]).credits, 3);
  assert.equal(entitlement(venue, [paid('one')]).credits, 1);
  assert.equal(entitlement(venue, [paid('three', ['a'])]).credits, 2);
  assert.equal(entitlement(venue, [paid('three'), paid('one')]).credits, 4);
});

test('a package can never go below zero picks', () => {
  assert.equal(entitlement(venue, [paid('one', ['a', 'b'])]).credits, 0);
});

test('the whole night unlocks everything, including photos that arrive later', () => {
  const e = entitlement(venue, [paid('all')]);
  assert.equal(e.hasAll, true);
  assert.equal(e.credits, 0);
});

test('comped venues unlock everything without a purchase', () => {
  for (const mode of ['venue_comps', 'venue_pays']) {
    const e = entitlement({ ...venue, pricing_mode: mode }, []);
    assert.equal(e.comped, true);
    assert.equal(e.hasAll, true);
  }
});

test('only one and three are capped', () => {
  assert.deepEqual(CAP, { one: 1, three: 3 });
});

const photo = (id, score, extra = {}) => ({ id, score, flags: [], hidden: false, ...extra });

test('hidden photos never reach the guest', () => {
  const { list } = ordered([photo('a', 5), photo('b', 9, { hidden: true }), photo('c', 1)]);
  assert.deepEqual(list.map((p) => p.id), ['a', 'c']);
});

test('the strongest frame leads once there are three or more', () => {
  const { list, topId } = ordered([photo('a', 5), photo('b', 9), photo('c', 1), photo('d', 3)]);
  assert.equal(topId, 'b');
  assert.deepEqual(list.map((p) => p.id), ['b', 'a', 'c', 'd']);
});

test('with fewer than three photos the order is as shot', () => {
  const { list, topId } = ordered([photo('a', 1), photo('b', 9)]);
  assert.equal(topId, null);
  assert.deepEqual(list.map((p) => p.id), ['a', 'b']);
});

test('a flagged photo is never promoted to top pick', () => {
  const { list, topId } = ordered([photo('a', 5), photo('b', 9, { flags: ['dark'] }), photo('c', 1)]);
  assert.equal(topId, null);
  assert.deepEqual(list.map((p) => p.id), ['a', 'b', 'c']);
});

test('a hidden photo cannot be the top pick', () => {
  const { topId } = ordered([photo('a', 5), photo('b', 99, { hidden: true }), photo('c', 1), photo('d', 2)]);
  assert.equal(topId, 'a');
});

test('phone numbers are tidied into one format', () => {
  assert.equal(cleanPhone('202 555 0100'), '+12025550100');
  assert.equal(cleanPhone('(202) 555-0100'), '+12025550100');
  assert.equal(cleanPhone('+44 20 7946 0958'), '+442079460958');
  assert.equal(cleanPhone('12025550100'), '12025550100');
});

test('things that are not phone numbers are rejected', () => {
  for (const bad of ['', null, undefined, 'abc', '12345', '555-01']) assert.equal(cleanPhone(bad), null);
});

test('emails are lowercased and checked', () => {
  assert.equal(cleanEmail('  Xavier@AtcheOfficial.com '), 'xavier@atcheofficial.com');
  for (const bad of ['', null, 'nope', 'a@b', 'a b@c.com', '@c.com']) assert.equal(cleanEmail(bad), null);
});

test('typed text is trimmed, capped, and empty becomes nothing', () => {
  assert.equal(clean('  Jordan  '), 'Jordan');
  assert.equal(clean('x'.repeat(200), 60).length, 60);
  assert.equal(clean('   '), null);
  assert.equal(clean(42), null);
  assert.equal(clean(undefined), null);
});

import { withSession, withComps } from '../../lib/rules.js';

test('a session can override the venue price for one guest', () => {
  const venue = { pricing_mode: 'guest_pays', price_one: 800, price_three: 1800, price_all: 3500 };
  assert.equal(withSession(venue, {}).price_one, 800);
  assert.equal(withSession(venue, {}).custom, false);
  const custom = withSession(venue, { pricing_mode: 'guest_pays', price_one: 500, price_three: null, price_all: 2000 });
  assert.equal(custom.price_one, 500);
  assert.equal(custom.price_three, 1800, 'a blank price keeps the venue price');
  assert.equal(custom.price_all, 2000);
  assert.equal(custom.custom, true);
  const free = withSession(venue, { pricing_mode: 'venue_comps' });
  assert.equal(free.pricing_mode, 'venue_comps');
  assert.equal(free.venue_pricing_mode, 'guest_pays');
  assert.equal(withSession(venue, { pricing_mode: 'nonsense' }).pricing_mode, 'guest_pays');
});

test('a photo given away free counts as owned', () => {
  const ent = withComps(entitlement({ pricing_mode: 'guest_pays' }, []), [{ id: 'a', comp: true }, { id: 'b', comp: false }]);
  assert.ok(ent.unlocked.has('a'));
  assert.ok(!ent.unlocked.has('b'));
  assert.equal(ent.hasAll, false);
});

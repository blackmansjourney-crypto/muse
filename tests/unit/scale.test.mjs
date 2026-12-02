import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { feeFor, groupBySlates, tokenFromScan, ownerStats, CONSENT_VERSION, entitlement } from '../../lib/rules.js';
import { sendSms, smsOn } from '../../lib/sms.js';

test('the consent wording has a dated version', () => {
  assert.match(CONSENT_VERSION, /^\d{4}-\d{2}-\d{2}$/);
});

test('the platform fee is a clean percentage and never exceeds the sale', () => {
  assert.equal(feeFor(1800, 10), 180);
  assert.equal(feeFor(3500, 12.5), 438);
  assert.equal(feeFor(800, 0), 0);
  assert.equal(feeFor(800, undefined), 0);
  assert.equal(feeFor(800, 'abc'), 0);
  assert.equal(feeFor(800, -5), 0);
  assert.equal(feeFor(800, 250), 800);
  assert.equal(feeFor(0, 10), 0);
});

test('a retouch purchase does not hand out extra photos', () => {
  const venue = { pricing_mode: 'guest_pays' };
  const e = entitlement(venue, [{ status: 'paid', package: 'retouch', photo_ids: ['a'] }]);
  assert.equal(e.hasAll, false);
  assert.equal(e.credits, 0);
  assert.deepEqual([...e.unlocked], ['a']);
});

test('a guest code is read only from a MUSE gallery link', () => {
  assert.equal(tokenFromScan('https://muse.atcheofficial.com/g/AbCdEf0123456789_-xyz'), 'AbCdEf0123456789_-xyz');
  assert.equal(tokenFromScan('https://muse.atcheofficial.com/g/AbCdEf0123456789_-xyz?paid=1'), 'AbCdEf0123456789_-xyz');
  assert.equal(tokenFromScan('https://example.com/g/short'), null);
  assert.equal(tokenFromScan('https://muse.atcheofficial.com/v/chicha'), null);
  assert.equal(tokenFromScan('WIFI:S:ClubGuest;T:WPA;P:hunter2;;'), null);
  assert.equal(tokenFromScan(''), null);
  assert.equal(tokenFromScan(null), null);
});

const roll = (s) => s.split(' ').map((x, i) => (x.startsWith('#') ? { key: 'slate' + i, token: x.slice(1) } : { key: x }));

test('photos after a code go to that guest until the next code', () => {
  const { groups, unassigned } = groupBySlates(roll('#jordan p1 p2 p3 #sam p4 p5'));
  assert.deepEqual(groups, [{ token: 'jordan', keys: ['p1', 'p2', 'p3'] }, { token: 'sam', keys: ['p4', 'p5'] }]);
  assert.deepEqual(unassigned, []);
});

test('the code frames themselves are never delivered', () => {
  const { groups, unassigned } = groupBySlates(roll('#jordan p1 #sam p2'));
  const all = [...groups.flatMap((g) => g.keys), ...unassigned];
  assert.ok(all.every((k) => !k.startsWith('slate')));
});

test('photos shot before any code are held back, not guessed', () => {
  const { groups, unassigned } = groupBySlates(roll('p0 p00 #jordan p1'));
  assert.deepEqual(unassigned, ['p0', 'p00']);
  assert.deepEqual(groups[0].keys, ['p1']);
});

test('coming back to the same guest later adds to their set', () => {
  const { groups } = groupBySlates(roll('#jordan p1 #sam p2 #jordan p3 p4'));
  assert.equal(groups.length, 2);
  assert.deepEqual(groups.find((g) => g.token === 'jordan').keys, ['p1', 'p3', 'p4']);
});

test('shooting a code twice in a row changes nothing', () => {
  const { groups } = groupBySlates(roll('#jordan #jordan p1 p2'));
  assert.deepEqual(groups, [{ token: 'jordan', keys: ['p1', 'p2'] }]);
});

test('a code with no photos after it sends nothing', () => {
  const { groups } = groupBySlates(roll('#jordan #sam p1'));
  assert.deepEqual(groups.find((g) => g.token === 'jordan').keys, []);
});

test('an empty roll is handled', () => {
  assert.deepEqual(groupBySlates([]), { groups: [], unassigned: [] });
});

const S = (id, created_at, consented = true) => ({ id, created_at, consent_at: consented ? created_at : null });

test('owner numbers add up night by night', () => {
  const sessions = [S('a', '2026-12-05T03:10:00Z'), S('b', '2026-12-05T04:00:00Z'), S('c', '2026-12-06T02:00:00Z'), S('d', '2026-12-06T02:30:00Z', false)];
  const photos = [{ session_id: 'a' }, { session_id: 'a' }, { session_id: 'c' }];
  const purchases = [{ session_id: 'a', amount: 1800, status: 'paid' }, { session_id: 'a', amount: 1500, status: 'paid' }, { session_id: 'c', amount: 800, status: 'paid' }, { session_id: 'b', amount: 3500, status: 'refunded' }];
  const out = ownerStats(sessions, photos, purchases, 20);
  assert.deepEqual(out.total, { guests: 3, delivered: 2, buyers: 2, gross: 4100, share: 820, sharePct: 20 });
  assert.equal(out.nights.length, 2);
  assert.ok(out.nights[0].night > out.nights[1].night, 'newest night first');
});

test('1am belongs to the night before, not the next day', () => {
  // 11pm Friday Dec 4 and 1:30am Saturday Dec 5, Eastern time
  const out = ownerStats([S('a', '2026-12-05T04:00:00Z'), S('b', '2026-12-05T06:30:00Z')], [], [], 0);
  assert.equal(out.nights.length, 1);
  assert.equal(out.nights[0].night, '2026-12-04');
  assert.equal(out.nights[0].guests, 2);
});

test('guests who never said yes are not counted for the owner', () => {
  const out = ownerStats([S('a', '2026-12-05T03:00:00Z', false)], [{ session_id: 'a' }], [], 50);
  assert.equal(out.total.guests, 0);
  assert.equal(out.nights.length, 0);
});

test('the venue share is clamped to a sane percentage', () => {
  const s = [S('a', '2026-12-05T03:00:00Z')];
  const p = [{ session_id: 'a', amount: 1000, status: 'paid' }];
  assert.equal(ownerStats(s, [], p, 150).total.share, 1000);
  assert.equal(ownerStats(s, [], p, -10).total.share, 0);
  assert.equal(ownerStats(s, [], p, 'x').total.share, 0);
});

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  for (const k of ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM', 'TWILIO_MESSAGING_SERVICE_SID']) delete process.env[k];
});

test('no texts are sent until Twilio is set up', async () => {
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return { ok: true };
  };
  assert.equal(smsOn(), false);
  assert.equal(await sendSms('+12025550100', 'hi'), false);
  assert.equal(called, false);
});

test('a text goes to the right number and always carries the opt-out', async () => {
  Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: '+12025550000' });
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, opts, form: new URLSearchParams(opts.body) });
    return { ok: true };
  };
  assert.equal(await sendSms('+12025550100', "You're up."), true);
  assert.match(calls[0].url, /Accounts\/ACtest\/Messages\.json$/);
  assert.equal(calls[0].form.get('To'), '+12025550100');
  assert.equal(calls[0].form.get('From'), '+12025550000');
  assert.match(calls[0].form.get('Body'), /Reply STOP to opt out\.$/);
  assert.match(calls[0].opts.headers.authorization, /^Basic /);
});

test('a text with no phone number, or a Twilio failure, does not break the night', async () => {
  Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM: '+12025550000' });
  globalThis.fetch = async () => ({ ok: false });
  assert.equal(await sendSms(null, 'x'), false);
  assert.equal(await sendSms('+12025550100', 'x'), false);
  globalThis.fetch = async () => {
    throw new Error('down');
  };
  assert.equal(await sendSms('+12025550100', 'x'), false);
});

// Walks the real flow on a deployed MUSE build using made-up guests and made-up photos.
// It never completes a payment and removes what it creates.
//
//   npm run test:hosted
//
// Needs BASE_URL plus the three Supabase values (same names as in Vercel). Put them in .env.local,
// which is ignored by git. TEST_EMAIL defaults to xavier@atcheofficial.com.

import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';

const BASE = (process.env.BASE_URL || '').replace(/\/$/, '');
const SUPA = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const EMAIL = process.env.TEST_EMAIL || 'xavier@atcheofficial.com';
const SLUG = 'muse-selftest';

const missing = Object.entries({ BASE_URL: BASE, NEXT_PUBLIC_SUPABASE_URL: SUPA, NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE }).filter(([, v]) => !v).map(([k]) => k);
if (missing.length) {
  console.error('Missing: ' + missing.join(', ') + '\nAdd them to .env.local and run again.');
  process.exit(2);
}

const results = [];
let failed = false;
async function step(name, fn) {
  try {
    const note = await fn();
    results.push(['PASS', name, note || '']);
    console.log('  PASS  ' + name + (note ? '  (' + note + ')' : ''));
  } catch (e) {
    failed = true;
    results.push(['FAIL', name, e.message]);
    console.log('  FAIL  ' + name + '\n        ' + String(e.message).split('\n')[0]);
  }
}

let bearer = '';
async function http(path, { body, auth = false, method } = {}) {
  const headers = {};
  if (auth) headers.authorization = 'Bearer ' + bearer;
  if (body) headers['content-type'] = 'application/json';
  const res = await fetch(BASE + path, { method: method || (body ? 'POST' : 'GET'), headers, body: body ? JSON.stringify(body) : undefined });
  let data = null;
  try {
    data = await res.json();
  } catch {}
  return { status: res.status, data };
}
const studio = (path, body) => http(path, { body, auth: true });
const guest = (token, body) => http('/api/g/' + token, { body });

async function fakePhoto(seed) {
  const w = 1200, h = 1600;
  const raw = Buffer.alloc(w * h * 3);
  for (let p = 0; p < w * h; p++) {
    const x = p % w, y = (p / w) | 0;
    const v = (Math.sin((x * seed) / 31) + Math.cos((y * seed) / 47)) * 55 + 115 + ((x * 7 + y * 13 * seed) % 29);
    raw[p * 3] = v;
    raw[p * 3 + 1] = (v * (seed % 3 + 1)) / 3;
    raw[p * 3 + 2] = 255 - v;
  }
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 88 }).toBuffer();
}

const anon = createClient(SUPA, ANON, { auth: { persistSession: false } });
const admin = createClient(SUPA, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
const run = Date.now().toString(36);
const made = [];
let venueId, A, B, L;

async function upload(sessionId, key, buffer) {
  const u = await studio('/api/studio/upload-url', { kind: 'photo', sessionId, clientKey: key, ext: 'jpg' });
  assert.equal(u.status, 200, 'upload link: ' + JSON.stringify(u.data));
  if (u.data.done) return { done: true };
  if (!u.data.skipUpload) {
    const up = await anon.storage.from('muse').uploadToSignedUrl(u.data.path, u.data.token, buffer, { contentType: 'image/jpeg' });
    assert.ok(!up.error, 'storage upload: ' + up.error?.message);
  }
  const r = await studio('/api/studio/sessions/' + sessionId, { action: 'photo', path: u.data.path, clientKey: key });
  assert.equal(r.status, 200, 'process photo: ' + JSON.stringify(r.data));
  return { ...r.data, path: u.data.path };
}

console.log(`\nMUSE hosted walk-through\n  build:  ${BASE}\n  as:     ${EMAIL}\n`);

try {
  await step('the site is up', async () => {
    const res = await fetch(BASE + '/');
    assert.equal(res.status, 200);
  });

  await step('studio refuses anyone who is not signed in', async () => {
    assert.equal((await http('/api/studio/overview')).status, 401);
    assert.equal((await http('/api/studio/sessions', { body: { venueId: 'x' } })).status, 401);
    assert.equal((await http('/api/studio/line?venueId=x')).status, 401);
    bearer = 'not-a-real-token';
    assert.equal((await studio('/api/studio/overview')).status, 401);
    bearer = '';
  });

  await step('the daily automation endpoint is locked', async () => {
    assert.equal((await http('/api/cron')).status, 401);
  });

  await step('a made-up gallery link shows nothing', async () => {
    assert.equal((await guest('this-token-does-not-exist-000')).status, 404);
    assert.equal((await http('/api/v/no-such-venue-here')).status, 404);
  });

  await step('the public browser key cannot read any table', async () => {
    for (const table of ['sessions', 'photos', 'purchases', 'messages', 'venues', 'photographers']) {
      const { data } = await anon.from(table).select('*').limit(1);
      assert.ok(!data || data.length === 0, table + ' is readable with the public key');
    }
  });

  await step('photographer signs in', async () => {
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: EMAIL });
    assert.ok(!link.error, 'sign-in link: ' + link.error?.message);
    const hash = link.data.properties.hashed_token;
    let v = await anon.auth.verifyOtp({ token_hash: hash, type: 'magiclink' });
    if (v.error) v = await anon.auth.verifyOtp({ token_hash: hash, type: 'email' });
    assert.ok(!v.error && v.data.session, 'verify: ' + v.error?.message);
    bearer = v.data.session.access_token;
    const o = await studio('/api/studio/overview');
    assert.equal(o.status, 200, JSON.stringify(o.data));
    return `payments ${o.data.ready.payments ? 'on' : 'off'}, email ${o.data.ready.email ? 'on' : 'off'}, concierge ${o.data.ready.concierge ? 'on' : 'off'}`;
  });
  if (!bearer) throw new Error('Cannot continue without sign-in.');

  await step('test venue is saved', async () => {
    const o = await studio('/api/studio/overview');
    const existing = o.data.venues.find((v) => v.slug === SLUG);
    const r = await studio('/api/studio/venues', { id: existing?.id, name: 'MUSE Self-Test', slug: SLUG, pricing_mode: 'guest_pays', price_one: 800, price_three: 1800, price_all: 3500, free_story: true, free_list: true, home_base: 'by the gold sign' });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    venueId = r.data.venue.id;
  });

  await step('photographer creates a code for Guest A and Guest B', async () => {
    for (const name of ['A', 'B']) {
      const r = await studio('/api/studio/sessions', { venueId, mode: 'guest' });
      assert.equal(r.status, 200, JSON.stringify(r.data));
      assert.ok(r.data.token.length >= 20);
      made.push(r.data.id);
      if (name === 'A') A = r.data;
      else B = r.data;
    }
    assert.notEqual(A.token, B.token);
  });

  await step('nothing happens until the guest says yes', async () => {
    const g = await guest(A.token);
    assert.equal(g.data.session.consented, false);
    assert.equal((await guest(A.token, { action: 'message', body: 'hi' })).status, 403);
    assert.equal((await guest(A.token, { action: 'consent', agree: false, age: true, phone: '2025550101' })).status, 400);
    assert.equal((await guest(A.token, { action: 'consent', agree: true, phone: '2025550101' })).status, 400, 'consent without the age confirmation should be refused');
    assert.equal((await guest(A.token, { action: 'consent', agree: true, age: true })).status, 400, 'consent without a phone number should be refused');
    assert.equal((await guest(A.token)).data.session.consented, false);
  });

  await step('Guest A and Guest B say yes', async () => {
    assert.equal((await guest(A.token, { action: 'consent', agree: true, age: true, name: 'Test A ' + run, phone: '2025550101' })).status, 200);
    assert.equal((await guest(B.token, { action: 'consent', agree: true, age: true, name: 'Test B ' + run, phone: '2025550102' })).status, 200);
    assert.equal((await guest(A.token)).data.session.consented, true);
  });

  const shots = [];
  await step('photographer uploads three photos for Guest A', async () => {
    for (let i = 1; i <= 3; i++) {
      const buf = await fakePhoto(i);
      const key = `selftest-${run}-${i}.jpg:${buf.length}:1`;
      const r = await upload(A.id, key, buf);
      assert.ok(r.id, 'no photo id returned');
      shots.push({ key, buf, id: r.id });
    }
    const s = await studio('/api/studio/sessions/' + A.id);
    assert.equal(s.data.photos.length, 3);
  });

  await step('retrying an upload does not create a duplicate', async () => {
    const again = await upload(A.id, shots[0].key, shots[0].buf);
    assert.equal(again.done, true, 'a retry should be recognised before uploading');
    const forced = await studio('/api/studio/sessions/' + A.id, { action: 'photo', path: `sessions/${A.id}/orig/x.jpg`, clientKey: shots[0].key });
    assert.equal(forced.data.duplicate, true);
    const s = await studio('/api/studio/sessions/' + A.id);
    assert.equal(s.data.photos.length, 3, 'photo count changed after retry');
  });

  await step('a photo cannot be filed into another guest\'s session', async () => {
    const r = await studio('/api/studio/sessions/' + B.id, { action: 'photo', path: `sessions/${A.id}/orig/anything.jpg`, clientKey: 'cross-' + run });
    assert.equal(r.status, 400);
  });

  await step('photographer uploads one photo for Guest B', async () => {
    const buf = await fakePhoto(7);
    await upload(B.id, `selftest-${run}-b.jpg:${buf.length}:1`, buf);
  });

  let aView;
  await step('Guest A sees three watermarked previews and nothing else', async () => {
    aView = (await guest(A.token)).data;
    assert.equal(aView.photos.length, 3);
    for (const p of aView.photos) {
      assert.equal(p.owned, false);
      assert.equal(p.file, null, 'full-quality file exposed before payment');
      assert.ok(p.url.includes(`/sessions/${A.id}/preview/`), 'unexpected image path');
      assert.ok(!p.url.includes('/orig/') && !p.url.includes('/display/'));
    }
  });

  await step('Guest A cannot see Guest B\'s photos, and B cannot see A\'s', async () => {
    const bView = (await guest(B.token)).data;
    assert.equal(bView.photos.length, 1);
    assert.ok(!JSON.stringify(aView).includes(B.id), 'Guest A response mentions Guest B');
    assert.ok(!JSON.stringify(bView).includes(A.id), 'Guest B response mentions Guest A');
    const bIds = new Set(bView.photos.map((p) => p.id));
    assert.ok(aView.photos.every((p) => !bIds.has(p.id)));
  });

  await step('preview images load, and files are not reachable without a signed link', async () => {
    const ok = await fetch(aView.photos[0].url);
    assert.equal(ok.status, 200);
    assert.match(ok.headers.get('content-type') || '', /image\/jpeg/);
    const stem = aView.photos[0].url.split('/preview/')[1].split('?')[0];
    for (const kind of ['preview', 'orig', 'display']) {
      const open = await fetch(`${SUPA}/storage/v1/object/public/muse/sessions/${A.id}/${kind}/${stem}`);
      assert.notEqual(open.status, 200, kind + ' file is publicly readable');
      const keyed = await fetch(`${SUPA}/storage/v1/object/muse/sessions/${A.id}/${kind}/${stem}`, { headers: { apikey: ANON, authorization: 'Bearer ' + ANON } });
      assert.notEqual(keyed.status, 200, kind + ' file is readable with the public key');
    }
  });

  await step('guest cannot unlock photos without paying', async () => {
    const r = await guest(A.token, { action: 'redeem', photoIds: [aView.photos[0].id] });
    assert.equal(r.status, 400);
    assert.equal((await guest(A.token)).data.photos.filter((p) => p.owned).length, 0);
  });

  await step('guest cannot pick another guest\'s photo at checkout or redeem', async () => {
    const bPhoto = (await guest(B.token)).data.photos[0].id;
    const r = await guest(A.token, { action: 'free', photoId: bPhoto });
    assert.equal(r.status, 400);
  });

  await step('checkout opens in Stripe TEST mode (no payment is made)', async () => {
    const r = await guest(B.token, { action: 'checkout', photoIds: [], package: 'all' });
    if (r.status === 502) return 'skipped: ' + r.data.error;
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.match(r.data.url, /^https:\/\/checkout\.stripe\.com\//);
    assert.ok(!r.data.url.includes('cs_live_'), 'THE DEPLOYED BUILD IS USING A LIVE STRIPE KEY. Switch to the test key before any proof run.');
    const fake = await guest(B.token, { action: 'confirm', checkoutId: 'cs_test_made_up_' + run });
    assert.equal(fake.data.ok, false, 'a made-up payment id was accepted');
    assert.equal((await guest(B.token)).data.hasAll, false, 'unpaid checkout unlocked photos');
  });

  await step('messages go both ways', async () => {
    assert.equal((await guest(A.token, { action: 'message', body: 'selftest hello ' + run })).status, 200);
    const s = await studio('/api/studio/sessions/' + A.id);
    assert.ok(s.data.messages.some((m) => m.sender === 'guest' && m.body.includes(run)));
    assert.equal((await studio('/api/studio/sessions/' + A.id, { action: 'message', body: 'selftest reply ' + run })).status, 200);
    const g = (await guest(A.token)).data;
    assert.ok(g.messages.some((m) => m.sender === 'photographer' && m.body.includes(run)));
    const ai = g.messages.filter((m) => m.sender === 'assistant').length;
    return ai ? 'concierge replied' : 'no concierge reply';
  });

  await step('the free Story photo can be claimed once', async () => {
    assert.equal((await guest(A.token, { action: 'free', photoId: aView.photos[0].id })).status, 200);
    const g = (await guest(A.token)).data;
    assert.equal(g.session.freePhotoId, aView.photos[0].id);
    assert.ok(g.session.freeUrl);
    await guest(A.token, { action: 'free', photoId: aView.photos[1].id });
    assert.equal((await guest(A.token)).data.session.freePhotoId, aView.photos[0].id, 'a second free photo was granted');
  });

  await step('hiding a photo removes it from the guest\'s gallery', async () => {
    const id = aView.photos[2].id;
    await studio('/api/studio/sessions/' + A.id, { action: 'hide', photoId: id, hidden: true });
    assert.equal((await guest(A.token)).data.photos.length, 2);
    await studio('/api/studio/sessions/' + A.id, { action: 'hide', photoId: id, hidden: false });
    assert.equal((await guest(A.token)).data.photos.length, 3);
  });

  await step('gifting unlocks clean full-quality files for that guest only', async () => {
    assert.equal((await studio('/api/studio/sessions/' + A.id, { action: 'gift' })).status, 200);
    const g = (await guest(A.token)).data;
    assert.ok(g.photos.every((p) => p.owned && p.file && p.file.includes(`/sessions/${A.id}/orig/`)));
    const file = await fetch(g.photos[0].file);
    assert.equal(file.status, 200);
    assert.equal((await guest(B.token)).data.photos[0].owned, false, 'Guest B was unlocked by Guest A\'s gift');
  });

  await step('the venue code puts a guest in line and the photographer can call them', async () => {
    const menu = await http('/api/v/' + SLUG);
    assert.equal(menu.status, 200);
    assert.deepEqual(menu.data.venue.prices, { one: 800, three: 1800, all: 3500 });
    assert.equal((await http('/api/v/' + SLUG, { body: { agree: true, age: true, name: 'x' } })).status, 400, 'joined without a phone number');
    assert.equal((await http('/api/v/' + SLUG, { body: { agree: true, name: 'x', phone: '2025550199' } })).status, 400, 'joined without the age confirmation');
    const j = await http('/api/v/' + SLUG, { body: { agree: true, age: true, name: 'Test Line ' + run, phone: '20255501' + String(Date.now() % 100).padStart(2, '0'), spot: 'Bar', look: 'selftest', package: null } });
    assert.equal(j.status, 200, JSON.stringify(j.data));
    assert.ok(!j.data.url, 'free list should not open checkout');
    L = j.data.token;
    const g = (await guest(L)).data;
    assert.equal(g.session.line, 'queued');
    assert.ok(g.session.place >= 1);
    assert.ok(g.session.beacon?.bg);
    const line = await studio('/api/studio/line?venueId=' + venueId);
    const row = line.data.line.find((r) => r.name === 'Test Line ' + run);
    assert.ok(row, 'guest missing from the line');
    made.push(row.id);
    assert.equal(row.spot, 'Bar');
    assert.equal(row.paid, false);
    await guest(L, { action: 'spot', spot: 'Patio', look: 'selftest moved' });
    assert.equal((await studio('/api/studio/line?venueId=' + venueId)).data.line.find((r) => r.id === row.id).spot, 'Patio');
    await studio('/api/studio/sessions/' + row.id, { action: 'call_up' });
    assert.equal((await guest(L)).data.session.line, 'up');
    await studio('/api/studio/sessions/' + row.id, { action: 'line_done' });
    assert.ok(!(await studio('/api/studio/line?venueId=' + venueId)).data.line.some((r) => r.id === row.id));
  });

  await step('the consent record is kept: when, and which wording', async () => {
    const { data } = await admin.from('sessions').select('consent_at, consent_version, age_ok').eq('id', A.id).single();
    assert.ok(data.consent_at);
    assert.match(data.consent_version || '', /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(data.age_ok, true);
  });

  await step('auto-sort only recognises this photographer\'s own guest codes', async () => {
    const r = await studio('/api/studio/resolve', { tokens: [A.token, 'someone-elses-token-000000', L] });
    assert.equal(r.status, 200);
    assert.equal(r.data.sessions[A.token].id, A.id);
    assert.equal(r.data.sessions['someone-elses-token-000000'], undefined);
    assert.equal((await http('/api/studio/resolve', { body: { tokens: [A.token] } })).status, 401);
  });

  await step('the venue owner page shows numbers and no guest details', async () => {
    const o = await studio('/api/studio/overview');
    const key = o.data.venues.find((v) => v.id === venueId).owner_key;
    assert.ok(key && key.length >= 20);
    const page = await http('/api/o/' + key);
    assert.equal(page.status, 200);
    assert.ok(page.data.total.guests >= 2);
    const text = JSON.stringify(page.data);
    for (const secret of ['Test A', 'Test B', '2025550101', A.token, B.token, A.id]) assert.ok(!text.includes(secret), 'owner page leaks ' + secret);
    assert.equal((await http('/api/o/not-a-real-owner-key-0000')).status, 404);
  });

  await step('a takedown request is accepted and needs a way to reply', async () => {
    assert.equal((await http('/api/takedown', { body: { detail: 'selftest' } })).status, 400);
    const r = await http('/api/takedown', { body: { name: 'Selftest ' + run, contact: 'selftest@example.com', venue: 'MUSE Self-Test', detail: 'Automated check, please ignore. ' + run } });
    assert.equal(r.status, 200);
    const acct = await studio('/api/studio/account');
    assert.equal(acct.status, 200);
    const mine = (acct.data.takedowns || []).find((t) => (t.detail || '').includes(run));
    if (mine) await studio('/api/studio/account', { action: 'takedown_done', id: mine.id });
    return acct.data.admin ? 'filed and closed' : 'filed';
  });

  await step('the health check reports what is switched on, with no keys in it', async () => {
    const r = await http('/api/health');
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.database, true);
    assert.equal(r.data.storage, true);
    assert.notEqual(r.data.payments, 'LIVE', 'THE DEPLOYED BUILD IS USING A LIVE STRIPE KEY');
    assert.ok(!/sk_|eyJ|re_/.test(JSON.stringify(r.data)));
    return `payments ${r.data.payments}, texts ${r.data.texts ? 'on' : 'off'}`;
  });

  await step('legal pages are up', async () => {
    for (const path of ['/terms', '/privacy', '/takedown']) assert.equal((await fetch(BASE + path)).status, 200, path);
  });

  await step('revoking access shuts the gallery immediately', async () => {
    const before = (await guest(A.token)).data.photos[0].url;
    assert.equal((await studio('/api/studio/sessions/' + A.id, { action: 'revoke' })).status, 200);
    const g = await guest(A.token);
    assert.equal(g.data.state, 'revoked');
    assert.equal(g.data.photos, undefined, 'photos still listed after revoke');
    assert.equal((await guest(A.token, { action: 'message', body: 'still here?' })).status, 410);
    assert.equal((await guest(A.token, { action: 'checkout', package: 'all' })).status, 410);
    const still = await fetch(before);
    return still.status === 200 ? 'note: an image link opened before revoking keeps working until it expires (15 min)' : '';
  });

  await step('a guest can delete their own photos and data', async () => {
    assert.equal((await guest(B.token, { action: 'delete' })).status, 200);
    assert.equal((await guest(B.token)).status, 404);
    assert.equal((await studio('/api/studio/sessions/' + B.id)).status, 404);
    const { data } = await admin.storage.from('muse').list(`sessions/${B.id}/preview`);
    assert.equal((data || []).length, 0, 'files left behind after the guest deleted their data');
  });
} catch (e) {
  failed = true;
  console.log('\n  STOPPED  ' + e.message);
} finally {
  if (bearer) {
    for (const id of made) await studio('/api/studio/sessions/' + id, { action: 'delete' }).catch(() => {});
    console.log('\n  cleaned up test sessions (the "MUSE Self-Test" venue is kept for next time)');
  }
}

const pass = results.filter((r) => r[0] === 'PASS').length;
console.log(`\n${pass} passed, ${results.length - pass} failed\n`);
console.log('Still needs two real phones: scanning the code off a screen, Apple Pay, the chime and color screen, and the text-the-link button.\n');
process.exit(failed ? 1 : 0);

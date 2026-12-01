import { db, store, stripe, signMany } from './server.js';

export const CAP = { one: 1, three: 3 };
export const GALLERY_DAYS = 7;
export const REFUND_MINUTES = 90;

export function packageFor(count) {
  if (count <= 1) return 'one';
  if (count <= 3) return 'three';
  return 'all';
}
export function priceOf(venue, pkg) {
  return pkg === 'one' ? venue.price_one : pkg === 'three' ? venue.price_three : venue.price_all;
}
export function packageLabel(pkg) {
  return pkg === 'one' ? 'One photo' : pkg === 'three' ? 'Any three photos' : 'The whole night';
}

// What a guest owns, worked out from paid purchases and the venue's pricing mode.
export function entitlement(venue, purchases) {
  const paid = purchases.filter((p) => p.status === 'paid');
  const comped = venue.pricing_mode !== 'guest_pays';
  const hasAll = comped || paid.some((p) => p.package === 'all');
  const unlocked = new Set();
  let credits = 0;
  for (const p of paid) {
    for (const id of p.photo_ids || []) unlocked.add(id);
    if (CAP[p.package]) credits += Math.max(0, CAP[p.package] - (p.photo_ids || []).length);
  }
  return { comped, hasAll, unlocked, credits, paidAny: paid.length > 0 };
}

// The line for a venue: paid guests first, then the free list, each in arrival order.
export async function lineFor(venueId) {
  const { data: rows } = await db()
    .from('sessions')
    .select('id, code, guest_name, phone, line_status, line_joined_at, token, spot, look, selfie_path')
    .eq('venue_id', venueId)
    .in('line_status', ['queued', 'up'])
    .order('line_joined_at', { ascending: true });
  const list = rows || [];
  if (!list.length) return [];
  const { data: paid } = await db()
    .from('purchases')
    .select('session_id, package')
    .in('session_id', list.map((r) => r.id))
    .eq('status', 'paid');
  const pk = {};
  for (const p of paid || []) pk[p.session_id] = p.package;
  return list
    .map((r) => ({ ...r, paid: !!pk[r.id], package: pk[r.id] || null }))
    .sort((a, b) => {
      if (a.line_status !== b.line_status) return a.line_status === 'up' ? -1 : 1;
      if (a.paid !== b.paid) return a.paid ? -1 : 1;
      return new Date(a.line_joined_at) - new Date(b.line_joined_at);
    });
}

// Money back automatically when someone pre-paid and no photos arrived in time.
export async function refundStale(sessionIds) {
  const s = stripe();
  let q = db()
    .from('purchases')
    .select('id, session_id, payment_intent, paid_at')
    .eq('status', 'paid')
    .eq('prepaid', true)
    .lt('paid_at', new Date(Date.now() - REFUND_MINUTES * 60000).toISOString());
  if (sessionIds) q = q.in('session_id', sessionIds);
  const { data: due } = await q.limit(50);
  let refunded = 0;
  for (const p of due || []) {
    const { count } = await db().from('photos').select('id', { count: 'exact', head: true }).eq('session_id', p.session_id);
    if (count) continue;
    try {
      if (s && p.payment_intent) await s.refunds.create({ payment_intent: p.payment_intent }, { idempotencyKey: 'muse-refund-' + p.id });
      await db().from('purchases').update({ status: 'refunded' }).eq('id', p.id);
      await db().from('sessions').update({ line_status: 'done' }).eq('id', p.session_id);
      await db().from('messages').insert({
        session_id: p.session_id,
        sender: 'assistant',
        body: 'No photos reached you in time, so your payment has been refunded in full. It can take a few days to show on your statement.',
      });
      refunded++;
    } catch (e) {
      console.error('refund failed', p.id, e?.message);
    }
  }
  return refunded;
}

export async function removeSessionFiles(sessionId) {
  const { data: photos } = await db().from('photos').select('original_path, preview_path, display_path').eq('session_id', sessionId);
  const paths = [];
  for (const p of photos || []) paths.push(p.original_path, p.preview_path, p.display_path);
  const { data: s } = await db().from('sessions').select('free_photo_path, selfie_path').eq('id', sessionId).maybeSingle();
  if (s?.free_photo_path) paths.push(s.free_photo_path);
  if (s?.selfie_path) paths.push(s.selfie_path);
  for (let i = 0; i < paths.length; i += 100) await store().remove(paths.slice(i, i + 100).filter(Boolean));
}

// Photos in the order a guest sees them: the strongest frame first, then as shot.
export function ordered(photos) {
  const visible = photos.filter((p) => !p.hidden);
  if (visible.length < 3) return { list: visible, topId: null };
  const top = visible.reduce((a, b) => (b.score > a.score ? b : a));
  if (top.flags?.length) return { list: visible, topId: null };
  return { list: [top, ...visible.filter((p) => p.id !== top.id)], topId: top.id };
}

export { signMany };

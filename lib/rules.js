// The rules of MUSE that involve no database or network: prices, what a guest owns,
// photo order and tidying what people type. Kept separate so they can be tested on their own.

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

// Photos in the order a guest sees them: the strongest frame first, then as shot.
export function ordered(photos) {
  const visible = photos.filter((p) => !p.hidden);
  if (visible.length < 3) return { list: visible, topId: null };
  const top = visible.reduce((a, b) => (b.score > a.score ? b : a));
  if (top.flags?.length) return { list: visible, topId: null };
  return { list: [top, ...visible.filter((p) => p.id !== top.id)], topId: top.id };
}

export const clean = (v, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '') || null;
export function cleanPhone(v) {
  const d = String(v || '').replace(/[^\d+]/g, '');
  if (d.replace(/\D/g, '').length < 7) return null;
  if (d.startsWith('+')) return d.slice(0, 16);
  return d.length === 10 ? '+1' + d : d.slice(0, 16);
}
export function cleanEmail(v) {
  const s = String(v || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s.slice(0, 160) : null;
}


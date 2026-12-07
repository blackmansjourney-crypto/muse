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
// What a guest is offered on their gallery, by how many photos are still locked and how
// many they picked. Nothing picked means "unlock what is here": one photo is the one-photo
// price, two or three is the three-photo price, four or more is the whole night.
// The whole night is used instead whenever it is not more expensive.
export function offerFor({ picked = 0, locked = 0, prices }) {
  const auto = picked === 0 && locked <= 3;
  const count = auto ? locked : picked;
  let pkg = picked === 0 && locked > 3 ? 'all' : packageFor(count);
  const cost = (k) => (k === 'one' ? prices.one : k === 'three' ? prices.three : prices.all);
  if (pkg !== 'all' && cost('all') <= cost(pkg)) pkg = 'all';
  return { pkg, price: cost(pkg), count, auto };
}

// The package for a checkout of these picks, never dearer than the whole night.
export function checkoutPackage(venue, count, wantAll) {
  const pkg = wantAll || !count ? 'all' : packageFor(count);
  return pkg !== 'all' && priceOf(venue, 'all') <= priceOf(venue, pkg) ? 'all' : pkg;
}

export function packageLabel(pkg) {
  if (pkg === 'tip') return 'Tip';
  if (pkg === 'share') return 'Split share';
  return pkg === 'one' ? 'One photo' : pkg === 'three' ? 'Any three photos' : 'The whole night';
}

// The pricing that applies to one guest: the venue's settings, unless this session overrides them.
export const PRICING_MODES = ['guest_pays', 'venue_comps', 'venue_pays'];
export function withSession(venue, session) {
  if (!venue || !session) return venue;
  const pick = (k) => (session[k] === null || session[k] === undefined ? venue[k] : session[k]);
  return {
    ...venue,
    pricing_mode: PRICING_MODES.includes(session.pricing_mode) ? session.pricing_mode : venue.pricing_mode,
    price_one: pick('price_one'),
    price_three: pick('price_three'),
    price_all: pick('price_all'),
    venue_pricing_mode: venue.pricing_mode,
    watermark: session.watermark || venue.watermark || 'center',
    venue_watermark: venue.watermark || 'center',
    custom: PRICING_MODES.includes(session.pricing_mode) || session.price_one != null || session.price_three != null || session.price_all != null,
  };
}

// Photos the photographer gave away one by one count as owned.
export function withComps(ent, photos) {
  for (const p of photos || []) if (p.comp) ent.unlocked.add(p.id);
  return ent;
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


// The wording version a guest agreed to. Change it whenever the consent text or the terms change.
export const CONSENT_VERSION = '2026-12-02';

// Platform fee on a sale, in cents. Never more than the sale, never negative.
export function feeFor(amount, pct) {
  const p = Number(pct);
  if (!Number.isFinite(p) || p <= 0 || !(amount > 0)) return 0;
  return Math.min(amount, Math.round((amount * Math.min(p, 100)) / 100));
}

// Auto-sort. A roll of photos in shooting order, where some frames are a guest's code
// shot off their screen. Every photo after a code belongs to that guest until the next code.
// Code frames themselves are never delivered.
export function groupBySlates(items) {
  const groups = [];
  const unassigned = [];
  let current = null;
  for (const it of items) {
    if (it.token) {
      current = groups.find((g) => g.token === it.token);
      if (!current) {
        current = { token: it.token, keys: [] };
        groups.push(current);
      }
    } else if (current) current.keys.push(it.key);
    else unassigned.push(it.key);
  }
  return { groups, unassigned };
}

// Pull a guest token out of whatever a code scan returned. Only MUSE gallery links count.
export function tokenFromScan(text) {
  const m = /\/g\/([A-Za-z0-9_-]{16,64})(?:[/?#]|$)/.exec(String(text || ''));
  return m ? m[1] : null;
}

// Numbers for a venue owner: what happened, night by night.
export function ownerStats(sessions, photos, purchases, sharePct, tz = 'America/New_York') {
  const night = (iso) => {
    // A night runs past midnight, so anything before 7am counts toward the evening before.
    const d = new Date(new Date(iso).getTime() - 7 * 3600000);
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  };
  const withPhotos = new Set(photos.map((p) => p.session_id));
  const paidBy = {};
  for (const p of purchases) if (p.status === 'paid') paidBy[p.session_id] = (paidBy[p.session_id] || 0) + p.amount;
  const by = {};
  for (const s of sessions) {
    if (!s.consent_at) continue;
    const k = night(s.created_at);
    const row = (by[k] ||= { night: k, guests: 0, delivered: 0, buyers: 0, gross: 0 });
    row.guests++;
    if (withPhotos.has(s.id)) row.delivered++;
    if (paidBy[s.id] != null) {
      row.buyers++;
      row.gross += paidBy[s.id];
    }
  }
  const nights = Object.values(by).sort((a, b) => (a.night < b.night ? 1 : -1));
  const total = nights.reduce((t, n) => ({ guests: t.guests + n.guests, delivered: t.delivered + n.delivered, buyers: t.buyers + n.buyers, gross: t.gross + n.gross }), { guests: 0, delivered: 0, buyers: 0, gross: 0 });
  const pct = Math.max(0, Math.min(100, Number(sharePct) || 0));
  return { nights, total: { ...total, share: Math.round((total.gross * pct) / 100), sharePct: pct } };
}

// Guest codes. Two letters and two numbers, like KM48: short enough to read across a bar.
// No I, O, Q, 0 or 1, so nobody mixes up a letter and a number.
export const CODE_LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
export const CODE_DIGITS = '23456789';
export function makeCode(rand) {
  const l = () => CODE_LETTERS[rand(CODE_LETTERS.length)];
  const d = () => CODE_DIGITS[rand(CODE_DIGITS.length)];
  return l() + l() + d() + d();
}
// What someone typed into the find box, tidied: capitals, no spaces or dashes, O read as 0 is not possible.
export const normalizeCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// Find guests by code (exact) or by name (starts with). Exact code matches come first.
export function findGuests(rows, q) {
  const code = normalizeCode(q);
  const name = String(q || '').trim().toLowerCase();
  if (!name) return [];
  const exact = code ? rows.filter((r) => normalizeCode(r.code) === code) : [];
  const byName = rows.filter((r) => !exact.includes(r) && String(r.name || '').toLowerCase().split(/\s+/).some((w) => w.startsWith(name)));
  return [...exact, ...byName];
}
// A link to the photographer's work. Only http(s); a bare domain or @handle is accepted too.
export function cleanUrl(v) {
  let s = typeof v === 'string' ? v.trim().slice(0, 300) : '';
  if (!s) return null;
  if (/^@[\w.]{1,30}$/.test(s)) s = 'https://instagram.com/' + s.slice(1);
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

// Tips. Preset amounts in cents, and what a guest may send: whole dollars, $1 to $100.
export const TIP_PRESETS = [300, 500, 1000];
export function cleanTip(v) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 100) return 0;
  return Math.min(10000, Math.round(n / 100) * 100);
}

// Split a price into equal shares in cents. Any odd cents go to the first share (the guest who started it).
export function splitShares(total, ways) {
  const n = Math.max(2, Math.min(4, Math.floor(ways) || 2));
  const each = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => (i === 0 ? total - each * (n - 1) : each));
}

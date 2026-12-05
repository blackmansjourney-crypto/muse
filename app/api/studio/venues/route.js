import { db, json, fail, body, clean, newToken, requirePhotographer } from '@/lib/server';
import { guard } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const cents = (v, d) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 100 && n <= 100000 ? n : d;
};

async function post_(req) {
  const { me, error } = await requirePhotographer(req);
  if (error) return error;
  const b = await body(req);
  const name = clean(b.name, 60);
  if (!name) return fail('Give the venue a name.');
  const slug = String(b.slug || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  if (slug.length < 2) return fail('The link name needs at least two letters.');
  const row = {
    name,
    slug,
    pricing_mode: ['guest_pays', 'venue_comps', 'venue_pays'].includes(b.pricing_mode) ? b.pricing_mode : 'guest_pays',
    price_one: cents(b.price_one, 800),
    price_three: cents(b.price_three, 1800),
    price_all: cents(b.price_all, 3500),
    free_story: b.free_story !== false,
    free_list: b.free_list !== false,
    home_base: clean(b.home_base, 80),
    min_age: [18, 19, 21].includes(Number(b.min_age)) ? Number(b.min_age) : 21,
    share_pct: Math.max(0, Math.min(100, Math.round(Number(b.share_pct) || 0))),
    price_retouch: Number(b.price_retouch) > 0 ? cents(b.price_retouch, 0) : 0,
  };
  if (['tiled', 'band', 'film', 'center'].includes(b.watermark)) row.watermark = b.watermark;
  if (typeof b.logo_path === 'string' && b.logo_path.startsWith(`logos/${me.id}/`)) row.logo_path = b.logo_path;
  if (typeof b.hero_path === 'string' && b.hero_path.startsWith(`heroes/${me.id}/`)) row.hero_path = b.hero_path;
  if (Array.isArray(b.preview_paths)) row.preview_paths = b.preview_paths.filter((p) => typeof p === 'string' && p.startsWith(`previews/${me.id}/`)).slice(0, 6);
  const q = b.id
    ? db().from('venues').update(row).eq('id', b.id).eq('photographer_id', me.id).select().single()
    : db().from('venues').insert({ ...row, photographer_id: me.id, owner_key: newToken() }).select().single();
  const { data, error: e } = await q;
  if (e) return fail(e.code === '23505' ? 'That link name is taken. Try another.' : 'Could not save the venue.', 400);
  return json({ venue: data });
}

export const POST = guard('studio/venues POST', post_);

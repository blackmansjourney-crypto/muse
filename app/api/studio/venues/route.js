import { db, json, fail, body, clean, requirePhotographer } from '@/lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const cents = (v, d) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 100 && n <= 100000 ? n : d;
};

export async function POST(req) {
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
  };
  if (typeof b.logo_path === 'string' && b.logo_path.startsWith(`logos/${me.id}/`)) row.logo_path = b.logo_path;
  const q = b.id
    ? db().from('venues').update(row).eq('id', b.id).eq('photographer_id', me.id).select().single()
    : db().from('venues').insert({ ...row, photographer_id: me.id }).select().single();
  const { data, error: e } = await q;
  if (e) return fail(e.code === '23505' ? 'That link name is taken. Try another.' : 'Could not save the venue.', 400);
  return json({ venue: data });
}

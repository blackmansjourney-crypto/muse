import { db, json, fail, body, appUrl, clean, cleanPhone, newToken, uniqueCode, signMany } from '@/lib/server';
import { priceOf, lineFor, GALLERY_DAYS } from '@/lib/core';
import { startCheckout } from '@/lib/pay';
import { CONSENT_VERSION } from '@/lib/rules';
import { guard, logEvent } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function venueBy(slug) {
  const { data } = await db().from('venues').select('*').eq('slug', String(slug || '').toLowerCase()).maybeSingle();
  return data;
}

async function get_(req, { params }) {
  const { slug } = await params;
  const venue = await venueBy(slug);
  if (!venue) return json({ state: 'gone' }, 404);
  const [{ data: photographer }, line, urls] = await Promise.all([
    db().from('photographers').select('display_name').eq('id', venue.photographer_id).single(),
    lineFor(venue.id),
    signMany([venue.logo_path, venue.hero_path, ...(venue.preview_paths || [])], 3600),
  ]);
  return json({
    state: 'ok',
    venue: {
      name: venue.name,
      mode: venue.pricing_mode,
      logoUrl: venue.logo_path ? urls[venue.logo_path] || null : null,
      prices: { one: venue.price_one, three: venue.price_three, all: venue.price_all },
      freeList: venue.free_list,
      homeBase: venue.home_base || null,
      heroUrl: urls[venue.hero_path || (venue.preview_paths || [])[0]] || null,
      previews: (venue.preview_paths || []).map((p) => urls[p]).filter(Boolean),
      minAge: venue.min_age || 21,
    },
    photographer: { name: photographer?.display_name || 'Your photographer' },
    waiting: line.filter((r) => r.line_status === 'queued').length,
  });
}

async function post_(req, { params }) {
  const { slug } = await params;
  const venue = await venueBy(slug);
  if (!venue) return fail('This venue is not set up.', 404);
  const b = await body(req);
  if (b.agree !== true) return fail('Tap yes to continue.');
  if (b.age !== true) return fail(`Confirm you are ${venue.min_age || 21} or older.`);
  const phone = cleanPhone(b.phone);
  if (!phone) return fail('Add a phone number so your photos can find you.');
  const comped = venue.pricing_mode !== 'guest_pays';
  const pkg = ['one', 'three', 'all'].includes(b.package) ? b.package : null;
  if (!pkg && !comped && !venue.free_list) return fail('Pick a package to get in line.');

  // Someone tapping twice should not end up in line twice.
  const { data: dupe } = await db()
    .from('sessions')
    .select('token')
    .eq('venue_id', venue.id)
    .eq('phone', phone)
    .eq('line_status', 'queued')
    .gt('created_at', new Date(Date.now() - 6 * 3600000).toISOString())
    .limit(1);
  if (dupe?.length && (!pkg || comped)) return json({ token: dupe[0].token });

  const now = new Date().toISOString();
  const paying = pkg && !comped;
  const ins = await db()
    .from('sessions')
    .insert({
      photographer_id: venue.photographer_id,
      venue_id: venue.id,
      token: newToken(),
      code: await uniqueCode(venue.photographer_id),
      guest_name: clean(b.name, 60),
      phone,
      spot: clean(b.spot, 40),
      look: clean(b.look, 80),
      source: 'menu',
      status: 'live',
      consent_at: now,
      consent_version: CONSENT_VERSION,
      age_ok: true,
      expires_at: new Date(Date.now() + GALLERY_DAYS * 86400000).toISOString(),
      line_status: paying ? null : 'queued',
      line_joined_at: paying ? null : now,
    })
    .select()
    .single();
  if (ins.error) return fail('Could not add you. Try again.', 500);
  const session = ins.data;
  await logEvent('consent', { photographerId: venue.photographer_id, sessionId: session.id, version: CONSENT_VERSION, source: 'menu' });
  if (!paying) return json({ token: session.token });
  const out = await startCheckout({ session, venue, pkg, amount: priceOf(venue, pkg), photoIds: [], prepaid: true, base: appUrl(req) });
  if (out.error) {
    await db().from('sessions').delete().eq('id', session.id);
    return fail(out.error, 502);
  }
  return json({ token: session.token, url: out.url });
}

export const GET = guard('v/slug GET', get_);
export const POST = guard('v/slug POST', post_);

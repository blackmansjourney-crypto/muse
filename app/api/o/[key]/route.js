import { db, json, signMany } from '@/lib/server';
import { ownerStats } from '@/lib/rules';
import { guard } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// The venue owner's page. A private link, read-only, numbers only: no guest names, phones or photos.
export const GET = guard('owner GET', async (req, { params }) => {
  const { key } = await params;
  if (!key || key.length < 16) return json({ state: 'gone' }, 404);
  const { data: venue } = await db().from('venues').select('*').eq('owner_key', key).maybeSingle();
  if (!venue) return json({ state: 'gone' }, 404);
  const since = new Date(Date.now() - 60 * 86400000).toISOString();
  const { data: sessions } = await db().from('sessions').select('id, created_at, consent_at').eq('venue_id', venue.id).gt('created_at', since).limit(5000);
  const ids = (sessions || []).map((s) => s.id);
  let photos = [], purchases = [];
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200);
    const [a, b] = await Promise.all([
      db().from('photos').select('session_id').in('session_id', part),
      db().from('purchases').select('session_id, amount, status').in('session_id', part).eq('status', 'paid'),
    ]);
    photos = photos.concat(a.data || []);
    purchases = purchases.concat(b.data || []);
  }
  const [{ data: photographer }, urls] = await Promise.all([
    db().from('photographers').select('display_name').eq('id', venue.photographer_id).single(),
    signMany([venue.logo_path]),
  ]);
  return json({
    state: 'ok',
    venue: { name: venue.name, mode: venue.pricing_mode, logoUrl: venue.logo_path ? urls[venue.logo_path] || null : null },
    photographer: photographer?.display_name || '',
    photosDelivered: photos.length,
    ...ownerStats(sessions || [], photos, purchases, venue.share_pct),
  });
});

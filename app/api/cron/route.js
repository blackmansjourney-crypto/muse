import { db, json, fail, appUrl } from '@/lib/server';
import { refundStale, removeSessionFiles } from '@/lib/core';
import { expireSplits } from '@/lib/split';
import { sendEmail } from '@/lib/email';
import { sendSms } from '@/lib/sms';
import { guard } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Runs once a day on its own: refunds, a morning-after nudge for unbought photos, one reminder before a gallery closes,
// deleting photos after their 7 days, and a recap of the last 24 hours.
async function get_(req) {
  const secret = process.env.CRON_SECRET || process.env.CRON_KEY;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return fail('Not allowed.', 401);
  const base = appUrl(req);
  const now = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  const out = { refunded: 0, nudged: 0, reminded: 0, purged: 0, recaps: 0 };

  out.refunded = await refundStale(null);
  out.splitsRefunded = await expireSplits();

  // One reminder, the day before the gallery closes, only to guests who have not bought.
  const { data: closing } = await db()
    .from('sessions')
    .select('id, token, email, guest_name, venue_id, expires_at')
    .eq('status', 'live')
    .is('reminder_sent_at', null)
    .not('email', 'is', null)
    .gt('expires_at', iso(now))
    .lt('expires_at', iso(now + 36 * 3600000))
    .limit(200);
  for (const s of closing || []) {
    const [{ count: photos }, { count: paid }] = await Promise.all([
      db().from('photos').select('id', { count: 'exact', head: true }).eq('session_id', s.id).eq('hidden', false),
      db().from('purchases').select('id', { count: 'exact', head: true }).eq('session_id', s.id).eq('status', 'paid'),
    ]);
    await db().from('sessions').update({ reminder_sent_at: iso(now) }).eq('id', s.id);
    if (!photos || paid) continue;
    const hoursLeft = Math.max(1, Math.round((new Date(s.expires_at).getTime() - now) / 3600000));
    const sent = await sendEmail({
      to: s.email,
      subject: `${hoursLeft} hours left on your photos`,
      heading: 'Last look.',
      lines: [`Your ${photos} ${photos === 1 ? 'photo comes' : 'photos come'} down in about ${hoursLeft} hours. After that they are deleted for good.`, 'This is the only reminder you will get.'],
      button: 'Open my gallery',
      url: `${base}/g/${s.token}`,
    });
    if (sent) out.reminded++;
  }

  // The morning after: one nudge to guests who have photos waiting and have not bought.
  // Skips anyone whose gallery is about to close, because the last-look reminder covers them.
  const { data: fresh } = await db()
    .from('sessions')
    .select('id, token, email, phone, guest_name, venue_id, expires_at')
    .eq('status', 'live')
    .not('consent_at', 'is', null)
    .is('nudge_sent_at', null)
    .is('reminder_sent_at', null)
    .lt('created_at', iso(now - 10 * 3600000))
    .gt('expires_at', iso(now + 36 * 3600000))
    .limit(200);
  for (const s of fresh || []) {
    if (!s.email && !s.phone) continue;
    const [{ count: photos }, { count: paid }, { data: venue }] = await Promise.all([
      db().from('photos').select('id', { count: 'exact', head: true }).eq('session_id', s.id).eq('hidden', false),
      db().from('purchases').select('id', { count: 'exact', head: true }).eq('session_id', s.id).eq('status', 'paid'),
      db().from('venues').select('name, pricing_mode').eq('id', s.venue_id).single(),
    ]);
    if (!photos) continue; // Nothing uploaded yet: try again tomorrow.
    await db().from('sessions').update({ nudge_sent_at: iso(now) }).eq('id', s.id);
    if (paid) continue;
    const first = String(s.guest_name || '').trim().split(/\s+/)[0];
    const where = venue?.name ? ` from ${venue.name}` : '';
    const url = `${base}/g/${s.token}`;
    const free = venue?.pricing_mode && venue.pricing_mode !== 'guest_pays';
    const a = s.email && (await sendEmail({
      to: s.email,
      subject: `${first ? first + ', your' : 'Your'} photos${where} are waiting`,
      heading: 'Still yours.',
      lines: [`${photos} ${photos === 1 ? 'photo' : 'photos'}${where} ${free ? 'are ready to save' : 'are waiting for you'}. The gallery stays up for a few more days, then they are deleted for good.`],
      button: 'See my photos',
      url,
    }));
    const b = s.phone && (await sendSms(s.phone, `${first ? first + ', your' : 'Your'} MUSE photos${where} are waiting: ${url}`));
    if (a || b) out.nudged++;
  }

  // Photos are deleted once the gallery has been closed for a day.
  const { data: expired } = await db()
    .from('sessions')
    .select('id')
    .lt('expires_at', iso(now - 86400000))
    .is('purged_at', null)
    .limit(100);
  for (const s of expired || []) {
    await removeSessionFiles(s.id);
    await db().from('photos').delete().eq('session_id', s.id);
    await db().from('sessions').update({ status: 'closed', free_photo_path: null, purged_at: iso(now) }).eq('id', s.id);
    out.purged++;
  }

  // Recap for each photographer who worked in the last 24 hours.
  const since = iso(now - 86400000);
  const { data: recent } = await db().from('sessions').select('id, photographer_id, consent_at').gt('created_at', since);
  const byOwner = {};
  for (const s of recent || []) (byOwner[s.photographer_id] ||= []).push(s);
  for (const [owner, list] of Object.entries(byOwner)) {
    const ids = list.map((s) => s.id);
    const [{ data: me }, { data: paid }, { data: withPhotos }] = await Promise.all([
      db().from('photographers').select('email').eq('id', owner).single(),
      db().from('purchases').select('session_id, amount, tip, package').in('session_id', ids).eq('status', 'paid'),
      db().from('photos').select('session_id').in('session_id', ids),
    ]);
    const opted = list.filter((s) => s.consent_at).length;
    const delivered = new Set((withPhotos || []).map((p) => p.session_id)).size;
    const noPhotos = list.filter((s) => s.consent_at && !(withPhotos || []).some((p) => p.session_id === s.id)).length;
    const buyers = new Set((paid || []).filter((p) => p.package !== 'tip').map((p) => p.session_id)).size;
    const revenue = (paid || []).reduce((a, p) => a + p.amount, 0);
    const tips = (paid || []).reduce((a, p) => a + (p.tip || 0), 0);
    const rate = opted ? Math.round((buyers / opted) * 100) : 0;
    const avg = buyers ? (revenue / buyers / 100).toFixed(2) : '0.00';
    const sent = await sendEmail({
      to: me?.email,
      subject: `MUSE recap: $${(revenue / 100).toFixed(2)} from ${buyers} buyer${buyers === 1 ? '' : 's'}`,
      heading: 'Last night.',
      lines: [
        `${opted} guests said yes. ${delivered} got photos. ${buyers} bought.`,
        `Buy rate ${rate}% (target 25%). Average order $${avg} (target $15). Total $${(revenue / 100).toFixed(2)}${tips ? `, plus $${(tips / 100).toFixed(2)} in tips` : ''}.`,
        ...(noPhotos ? [`${noPhotos} ${noPhotos === 1 ? 'guest said yes but has' : 'guests said yes but have'} no photos yet. They are at the top of your studio under Waiting for photos.`] : []),
      ],
      button: 'Open studio',
      url: `${base}/studio`,
    });
    if (sent) out.recaps++;
  }
  return json(out);
}

export const GET = guard('cron GET', get_);

import { db, json, body, clean, cleanUrl, newToken, requirePhotographer, signMany } from '@/lib/server';
import { smsOn } from '@/lib/sms';
import { refundStale } from '@/lib/core';
import { aiOn } from '@/lib/ai';
import { guard } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function get_(req) {
  const { me, error } = await requirePhotographer(req);
  if (error) return error;
  const [{ data: venues }, { data: sessions }] = await Promise.all([
    db().from('venues').select('*').eq('photographer_id', me.id).order('created_at', { ascending: true }),
    db().from('sessions').select('*').eq('photographer_id', me.id).order('created_at', { ascending: false }).limit(150),
  ]);
  for (const v of venues || []) {
    if (!v.owner_key) {
      v.owner_key = newToken();
      await db().from('venues').update({ owner_key: v.owner_key }).eq('id', v.id);
    }
  }
  const ids = (sessions || []).map((s) => s.id);
  let photos = [], purchases = [], messages = [];
  if (ids.length) {
    await refundStale(ids);
    const r = await Promise.all([
      db().from('photos').select('session_id').in('session_id', ids),
      db().from('purchases').select('session_id, amount, tip, status, package').in('session_id', ids).in('status', ['paid', 'refunded']),
      db().from('messages').select('session_id, sender, created_at').in('session_id', ids).order('created_at', { ascending: false }).limit(600),
    ]);
    photos = r[0].data || [];
    purchases = r[1].data || [];
    messages = r[2].data || [];
  }
  const count = {}, paid = {}, last = {};
  for (const p of photos) count[p.session_id] = (count[p.session_id] || 0) + 1;
  for (const p of purchases) if (p.status === 'paid') paid[p.session_id] = (paid[p.session_id] || 0) + p.amount + (p.tip || 0);
  for (const m of messages) if (!last[m.session_id]) last[m.session_id] = m.sender;
  const vname = Object.fromEntries((venues || []).map((v) => [v.id, v.name]));
  const since = Date.now() - 16 * 3600000;
  const rows = (sessions || []).map((s) => ({
    id: s.id,
    code: s.code,
    name: s.guest_name,
    venue: vname[s.venue_id] || '',
    venueId: s.venue_id,
    status: s.status,
    consented: !!s.consent_at,
    line: s.line_status,
    photos: count[s.id] || 0,
    paid: paid[s.id] != null,
    amount: paid[s.id] || 0,
    waiting: last[s.id] === 'guest',
    createdAt: s.created_at,
    tonight: new Date(s.created_at).getTime() > since,
  }));
  const tonight = rows.filter((r) => r.tonight);
  const urls = await signMany((venues || []).flatMap((v) => [v.logo_path, ...(v.preview_paths || [])]), 3600);
  return json({
    me: { name: me.display_name, email: me.email, admin: !!me.admin, workUrl: me.work_url || '' },
    stats: {
      open: tonight.filter((r) => r.status !== 'closed' && r.status !== 'revoked' && !r.photos).length,
      delivered: tonight.filter((r) => r.photos).length,
      bought: tonight.filter((r) => r.paid).length,
      revenue: tonight.reduce((a, r) => a + r.amount, 0),
      opted: tonight.filter((r) => r.consented).length,
    },
    sessions: rows,
    venues: (venues || []).map((v) => ({ ...v, logoUrl: v.logo_path ? urls[v.logo_path] || null : null, previewUrls: Object.fromEntries((v.preview_paths || []).map((p) => [p, urls[p]]).filter((x) => x[1])) })),
    ready: { payments: !!process.env.STRIPE_SECRET_KEY, email: !!process.env.RESEND_API_KEY, concierge: aiOn(), texts: smsOn() },
  });
}

async function post_(req) {
  const { me, error } = await requirePhotographer(req);
  if (error) return error;
  const b = await body(req);
  const name = clean(b.displayName, 40);
  if (name) await db().from('photographers').update({ display_name: name }).eq('id', me.id);
  if ('workUrl' in b) {
    const url = cleanUrl(b.workUrl);
    if (b.workUrl && !url) return json({ error: 'That link does not look right. Try something like instagram.com/yourname.' }, 400);
    await db().from('photographers').update({ work_url: url }).eq('id', me.id);
  }
  return json({ ok: true });
}

export const GET = guard('studio/overview GET', get_);
export const POST = guard('studio/overview POST', post_);

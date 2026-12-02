import { db, stripe, json, fail, body, appUrl, requirePhotographer } from '@/lib/server';
import { guard, logEvent } from '@/lib/log';
import { sendEmail } from '@/lib/email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function payoutState(me) {
  const s = stripe();
  if (!s || !me.stripe_account_id) return { connected: false, ready: false };
  try {
    const acct = await s.accounts.retrieve(me.stripe_account_id);
    const ready = !!(acct.charges_enabled && acct.payouts_enabled);
    if (ready !== me.payouts_ready) await db().from('photographers').update({ payouts_ready: ready }).eq('id', me.id);
    return { connected: true, ready };
  } catch {
    return { connected: true, ready: false };
  }
}

export const GET = guard('account GET', async (req) => {
  const { me, error } = await requirePhotographer(req);
  if (error) return error;
  const feePct = Number(process.env.PLATFORM_FEE_PCT) || 0;
  let ev = db().from('events').select('id, kind, detail, session_id, created_at').order('created_at', { ascending: false }).limit(80);
  ev = me.admin ? ev.or(`photographer_id.eq.${me.id},photographer_id.is.null`) : ev.eq('photographer_id', me.id);
  const [{ data: events }, payouts] = await Promise.all([ev, payoutState(me)]);
  const out = { admin: !!me.admin, events: events || [], payouts: { ...payouts, feePct, needed: !me.admin } };
  if (me.admin) {
    const [{ data: people }, { data: takedowns }] = await Promise.all([
      db().from('photographers').select('id, email, display_name, status, payouts_ready, created_at').order('created_at', { ascending: false }).limit(200),
      db().from('takedowns').select('*').eq('status', 'open').order('created_at', { ascending: false }).limit(50),
    ]);
    out.photographers = people || [];
    out.takedowns = takedowns || [];
  }
  return json(out);
});

export const POST = guard('account POST', async (req) => {
  const { me, error } = await requirePhotographer(req);
  if (error) return error;
  const b = await body(req);

  if (b.action === 'connect') {
    const s = stripe();
    if (!s) return fail('Payments are not switched on yet.');
    let id = me.stripe_account_id;
    try {
      if (!id) {
        const acct = await s.accounts.create({ type: 'express', email: me.email, capabilities: { card_payments: { requested: true }, transfers: { requested: true } }, metadata: { muse_photographer: me.id } });
        id = acct.id;
        await db().from('photographers').update({ stripe_account_id: id }).eq('id', me.id);
      }
      const link = await s.accountLinks.create({ account: id, type: 'account_onboarding', refresh_url: appUrl(req) + '/studio', return_url: appUrl(req) + '/studio' });
      return json({ url: link.url });
    } catch (e) {
      return fail('Stripe could not start payout setup: ' + String(e?.message || '').slice(0, 160), 502);
    }
  }

  if (!me.admin) return fail('Not allowed.', 403);

  if (b.action === 'approve' || b.action === 'pause') {
    const status = b.action === 'approve' ? 'active' : 'paused';
    const { data: who } = await db().from('photographers').update({ status }).eq('id', b.id).neq('id', me.id).select('email').maybeSingle();
    if (!who) return fail('Photographer not found.', 404);
    await logEvent(b.action === 'approve' ? 'photographer_approved' : 'photographer_paused', { photographerId: me.id, email: who.email });
    if (status === 'active') {
      await sendEmail({ to: who.email, subject: 'Your MUSE studio is on', heading: 'You are in.', lines: ['Your studio is switched on. Sign in, add your first venue, and connect payouts before your first night.'], button: 'Open studio', url: appUrl(req) + '/studio' });
    }
    return json({ ok: true });
  }

  if (b.action === 'takedown_done') {
    await db().from('takedowns').update({ status: 'done' }).eq('id', b.id);
    await logEvent('takedown_closed', { photographerId: me.id, takedown: b.id });
    return json({ ok: true });
  }
  return fail('Unknown request.');
});

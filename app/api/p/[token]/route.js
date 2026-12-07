import { json, fail, body, appUrl } from '@/lib/server';
import { loadShare, shareView, startShareCheckout } from '@/lib/split';
import { confirmCheckout } from '@/lib/pay';
import { guard } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// A friend's share of a split: see what it is for, pay it, and get the photos once everyone has paid.
async function get_(req, { params }) {
  const { token } = await params;
  const ctx = await loadShare(token);
  if (!ctx) return json({ state: 'gone' }, 404);
  if (ctx.share.status === 'pending' && ctx.share.stripe_session_id && new URL(req.url).searchParams.get('check')) {
    await confirmCheckout(ctx.share.stripe_session_id).catch(() => false);
    return json(await shareView(await loadShare(token), appUrl(req)));
  }
  return json(await shareView(ctx, appUrl(req)));
}

async function post_(req, { params }) {
  const { token } = await params;
  const ctx = await loadShare(token);
  if (!ctx) return fail('This link is no longer active.', 404);
  const b = await body(req);
  if (b.action === 'pay') {
    const out = await startShareCheckout(ctx, appUrl(req));
    if (out.error) return fail(out.error, 400);
    return json({ url: out.url });
  }
  if (b.action === 'confirm') {
    const ok = await confirmCheckout(String(b.checkoutId || ''));
    return json({ ok });
  }
  return fail('Unknown request.');
}

export const GET = guard('p/token GET', get_);
export const POST = guard('p/token POST', post_);

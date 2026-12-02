import { stripe, json, fail } from '@/lib/server';
import { confirmCheckout } from '@/lib/pay';
import { guard } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Optional safety net. Payments are also confirmed when the guest lands back on their gallery,
// so the app works without this. Set STRIPE_WEBHOOK_SECRET to switch it on.
async function post_(req) {
  const s = stripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!s || !secret) return fail('Webhook not configured.', 503);
  let event;
  try {
    event = await s.webhooks.constructEventAsync(await req.text(), req.headers.get('stripe-signature') || '', secret);
  } catch {
    return fail('Bad signature.', 400);
  }
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    await confirmCheckout(event.data.object.id);
  }
  return json({ received: true });
}

export const POST = guard('stripe/webhook POST', post_);

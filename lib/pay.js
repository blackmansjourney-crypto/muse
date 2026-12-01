import { db, stripe } from './server.js';
import { packageLabel } from './core.js';

export async function startCheckout({ session, venue, pkg, amount, photoIds, prepaid, base }) {
  const s = stripe();
  if (!s) return { error: 'Payments are not switched on yet.' };
  const ins = await db()
    .from('purchases')
    .insert({ session_id: session.id, package: pkg, amount, photo_ids: photoIds || [], prepaid: !!prepaid })
    .select()
    .single();
  if (ins.error) return { error: 'Could not start checkout.' };
  const purchase = ins.data;
  try {
    const cs = await s.checkout.sessions.create({
      mode: 'payment',
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'usd',
            unit_amount: amount,
            product_data: { name: `${packageLabel(pkg)} · ${venue.name}`, description: 'MUSE photos, powered by ATCHÉ' },
          },
        },
      ],
      customer_email: session.email || undefined,
      success_url: `${base}/g/${session.token}?paid={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/g/${session.token}`,
      metadata: { purchase_id: purchase.id, muse_session: session.id },
      payment_intent_data: { metadata: { purchase_id: purchase.id, muse_session: session.id } },
    });
    await db().from('purchases').update({ stripe_session_id: cs.id }).eq('id', purchase.id);
    return { url: cs.url };
  } catch (e) {
    await db().from('purchases').delete().eq('id', purchase.id);
    console.error('checkout failed', e?.message);
    return { error: 'Checkout could not open. Try again.' };
  }
}

// Called when the guest returns from Stripe and again by the optional webhook.
// Asks Stripe directly whether the payment went through; never trusts the browser.
export async function confirmCheckout(checkoutId) {
  const s = stripe();
  if (!s || !checkoutId) return false;
  const { data: purchase } = await db().from('purchases').select('*').eq('stripe_session_id', checkoutId).maybeSingle();
  if (!purchase) return false;
  if (purchase.status !== 'pending') return purchase.status === 'paid';
  const cs = await s.checkout.sessions.retrieve(checkoutId);
  if (cs.payment_status !== 'paid') return false;
  const pi = typeof cs.payment_intent === 'string' ? cs.payment_intent : cs.payment_intent?.id || null;
  const upd = await db()
    .from('purchases')
    .update({ status: 'paid', paid_at: new Date().toISOString(), payment_intent: pi })
    .eq('id', purchase.id)
    .eq('status', 'pending')
    .select();
  if (upd.data?.length && purchase.prepaid) {
    await db()
      .from('sessions')
      .update({ line_status: 'queued', line_joined_at: new Date().toISOString() })
      .eq('id', purchase.session_id)
      .is('line_status', null);
  }
  const email = cs.customer_details?.email;
  if (email) await db().from('sessions').update({ email: email.toLowerCase() }).eq('id', purchase.session_id).is('email', null);
  return true;
}

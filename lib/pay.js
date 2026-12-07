import { db, stripe } from './server.js';
import { packageLabel, feeFor } from './core.js';
import { logEvent } from './log.js';
import { settleSplit } from './split.js';

export async function startCheckout({ session, venue, pkg, amount, photoIds, prepaid, base, tip = 0 }) {
  const s = stripe();
  if (!s) return { error: 'Payments are not switched on yet.' };
  // When the photographer has their own payout account, the sale goes to them and the platform keeps its fee.
  const { data: owner } = await db().from('photographers').select('stripe_account_id, payouts_ready').eq('id', session.photographer_id).maybeSingle();
  const split = owner?.stripe_account_id && owner.payouts_ready;
  // The platform fee is taken from the photos only. Tips go to the photographer in full.
  const fee = split ? feeFor(amount, process.env.PLATFORM_FEE_PCT) : 0;
  const label = pkg === 'retouch' ? 'Retouched edit' : packageLabel(pkg);
  const { data: who } = await db().from('photographers').select('display_name').eq('id', session.photographer_id).maybeSingle();
  const tipFor = String(who?.display_name || 'your photographer').split(' ')[0];
  const ins = await db()
    .from('purchases')
    .insert({ session_id: session.id, package: pkg, amount, tip, fee, photo_ids: photoIds || [], prepaid: !!prepaid })
    .select()
    .single();
  if (ins.error) return { error: 'Could not start checkout.' };
  const purchase = ins.data;
  try {
    const cs = await s.checkout.sessions.create({
      mode: 'payment',
      line_items: [
        ...(amount > 0
          ? [{ quantity: 1, price_data: { currency: 'usd', unit_amount: amount, product_data: { name: `${label} · ${venue.name}`, description: 'MUSE photos, powered by ATCHÉ' } } }]
          : []),
        ...(tip > 0
          ? [{ quantity: 1, price_data: { currency: 'usd', unit_amount: tip, product_data: { name: `Tip for ${tipFor}`, description: 'Goes to your photographer in full' } } }]
          : []),
      ],
      customer_email: session.email || undefined,
      success_url: `${base}/g/${session.token}?paid={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/g/${session.token}`,
      metadata: { purchase_id: purchase.id, muse_session: session.id },
      payment_intent_data: {
        metadata: { purchase_id: purchase.id, muse_session: session.id },
        receipt_email: session.email || undefined,
        ...(split ? { application_fee_amount: fee, transfer_data: { destination: owner.stripe_account_id } } : {}),
      },
      ...(process.env.STRIPE_TAX === 'on' ? { automatic_tax: { enabled: true } } : {}),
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
  if (purchase.status !== 'pending') {
    if (purchase.split_id && purchase.status === 'paid') await settleSplit(purchase.split_id);
    return purchase.status === 'paid';
  }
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
  if (upd.data?.length) {
    const { data: owner } = await db().from('sessions').select('photographer_id').eq('id', purchase.session_id).maybeSingle();
    await logEvent('purchase', { photographerId: owner?.photographer_id || null, sessionId: purchase.session_id, package: purchase.package, amount: purchase.amount, prepaid: purchase.prepaid });
    if (purchase.package === 'retouch' && purchase.photo_ids?.length) {
      await db().from('photos').update({ retouch: 'requested' }).in('id', purchase.photo_ids).eq('session_id', purchase.session_id);
      await db().from('messages').insert({ session_id: purchase.session_id, sender: 'assistant', body: 'Retouch paid. Your photographer will replace this photo with the retouched edit, usually within a day. It will appear here on its own.' });
    }
  }
  if (purchase.split_id) {
    await settleSplit(purchase.split_id);
    return true;
  }
  const email = cs.customer_details?.email;
  if (email) await db().from('sessions').update({ email: email.toLowerCase() }).eq('id', purchase.session_id).is('email', null);
  return true;
}

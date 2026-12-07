// Split payments: a guest splits their photos 2 to 4 ways and sends each friend a pay link.
// Every share is its own Stripe payment. The photos unlock for everyone once all shares are paid.
// If the group has not finished within 24 hours, the shares that were paid are refunded.
import { db, stripe, newToken, signMany } from './server.js';
import { feeFor, priceOf, packageLabel, ordered } from './core.js';
import { splitShares } from './rules.js';
import { logEvent } from './log.js';

export const SPLIT_HOURS = 24;

export async function openSplitFor(sessionId) {
  const { data: split } = await db().from('splits').select('*').eq('session_id', sessionId).eq('status', 'open').gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!split) return null;
  const { data: shares } = await db().from('purchases').select('id, amount, status, share_token, created_at').eq('split_id', split.id).order('created_at', { ascending: true });
  return { split, shares: shares || [] };
}

export async function createSplit({ session, venue, pkg, photoIds, ways }) {
  const total = priceOf(venue, pkg);
  const amounts = splitShares(total, ways);
  const ins = await db()
    .from('splits')
    .insert({ session_id: session.id, package: pkg, photo_ids: pkg === 'all' ? [] : photoIds, total, ways, expires_at: new Date(Date.now() + SPLIT_HOURS * 3600000).toISOString() })
    .select()
    .single();
  if (ins.error) return { error: 'Could not set up the split.' };
  const rows = amounts.map((amount, i) => ({
    session_id: session.id,
    package: 'share',
    amount,
    tip: 0,
    fee: 0,
    photo_ids: [],
    prepaid: false,
    split_id: ins.data.id,
    share_token: newToken(),
    // Keep the order of shares stable: the guest's own share is first.
    created_at: new Date(Date.now() + i).toISOString(),
  }));
  const sh = await db().from('purchases').insert(rows).select('id');
  if (sh.error) {
    await db().from('splits').delete().eq('id', ins.data.id);
    return { error: 'Could not set up the split.' };
  }
  await logEvent('split', { photographerId: session.photographer_id, sessionId: session.id, package: pkg, ways, amount: total });
  return { ok: true };
}

// Everything a share link page needs.
export async function loadShare(token) {
  if (!token || token.length < 16) return null;
  const { data: share } = await db().from('purchases').select('*').eq('share_token', token).maybeSingle();
  if (!share?.split_id) return null;
  const [{ data: split }, { data: session }] = await Promise.all([
    db().from('splits').select('*').eq('id', share.split_id).single(),
    db().from('sessions').select('*').eq('id', share.session_id).single(),
  ]);
  if (!split || !session) return null;
  const { data: venue } = await db().from('venues').select('*').eq('id', session.venue_id).single();
  const { data: all } = await db().from('purchases').select('id, status, amount').eq('split_id', split.id);
  return { share, split, session, venue, shares: all || [] };
}

export async function shareView(ctx, base) {
  const { share, split, session, venue, shares } = ctx;
  const { data: photosRaw } = await db().from('photos').select('*').eq('session_id', session.id).order('created_at', { ascending: true });
  const { list, topId } = ordered(photosRaw || []);
  const mine = split.package === 'all' ? list : list.filter((p) => split.photo_ids.includes(p.id));
  const open = split.status === 'paid';
  const urls = await signMany(mine.flatMap((p) => (open ? [p.display_path, p.original_path] : [p.preview_path])), 3600);
  return {
    state: 'ok',
    venue: venue.name,
    guest: String(session.guest_name || '').split(' ')[0] || 'Your friend',
    label: split.package === 'all' ? 'The whole night' : mine.length === 1 ? 'One photo' : `${mine.length} photos`,
    amount: share.amount,
    total: split.total,
    ways: split.ways,
    paidCount: shares.filter((s) => s.status === 'paid').length,
    paid: share.status === 'paid',
    status: split.status,
    expiresAt: split.expires_at,
    photos: mine.map((p, i) => ({ id: p.id, n: i + 1, top: p.id === topId, url: urls[open ? p.display_path : p.preview_path] || null, file: open ? urls[p.original_path] || null : null })),
  };
}

export async function startShareCheckout(ctx, base) {
  const s = stripe();
  if (!s) return { error: 'Payments are not switched on yet.' };
  const { share, split, session, venue } = ctx;
  if (share.status === 'paid') return { error: 'Your share is already paid.' };
  if (split.status !== 'open' || new Date(split.expires_at) < new Date()) return { error: 'This split has closed.' };
  const { data: owner } = await db().from('photographers').select('stripe_account_id, payouts_ready').eq('id', session.photographer_id).maybeSingle();
  const connect = owner?.stripe_account_id && owner.payouts_ready;
  const fee = connect ? feeFor(share.amount, process.env.PLATFORM_FEE_PCT) : 0;
  try {
    const cs = await s.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: share.amount, product_data: { name: `Your share · ${packageLabel(split.package)} · ${venue.name}`, description: `Split ${split.ways} ways · MUSE photos, powered by ATCHÉ` } } }],
      success_url: `${base}/p/${share.share_token}?paid={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/p/${share.share_token}`,
      metadata: { purchase_id: share.id, muse_session: session.id, muse_split: split.id },
      payment_intent_data: {
        metadata: { purchase_id: share.id, muse_session: session.id, muse_split: split.id },
        ...(connect ? { application_fee_amount: fee, transfer_data: { destination: owner.stripe_account_id } } : {}),
      },
      ...(process.env.STRIPE_TAX === 'on' ? { automatic_tax: { enabled: true } } : {}),
    });
    await db().from('purchases').update({ stripe_session_id: cs.id, fee }).eq('id', share.id);
    return { url: cs.url };
  } catch (e) {
    console.error('share checkout failed', e?.message);
    return { error: 'Checkout could not open. Try again.' };
  }
}

async function refund(p) {
  const s = stripe();
  try {
    if (s && p.payment_intent) await s.refunds.create({ payment_intent: p.payment_intent }, { idempotencyKey: 'muse-refund-' + p.id });
    await db().from('purchases').update({ status: 'refunded' }).eq('id', p.id);
  } catch (e) {
    console.error('share refund failed', e?.message);
  }
}

// After a share is paid: when every share is in, unlock the photos once. A share paid after the
// split closed is refunded straight away.
export async function settleSplit(splitId) {
  const { data: split } = await db().from('splits').select('*').eq('id', splitId).maybeSingle();
  if (!split) return;
  const { data: shares } = await db().from('purchases').select('id, status, payment_intent').eq('split_id', split.id).eq('package', 'share');
  if (split.status !== 'open') {
    if (split.status === 'refunded') for (const p of (shares || []).filter((x) => x.status === 'paid')) await refund(p);
    return;
  }
  if (!(shares || []).length || shares.some((p) => p.status !== 'paid')) return;
  const won = await db().from('splits').update({ status: 'paid' }).eq('id', split.id).eq('status', 'open').select();
  if (!won.data?.length) return;
  // The unlock itself: one paid purchase for the package, worth $0 because the shares carry the money.
  await db().from('purchases').insert({ session_id: split.session_id, package: split.package, amount: 0, status: 'paid', paid_at: new Date().toISOString(), photo_ids: split.photo_ids || [], split_id: split.id });
  await logEvent('split_paid', { sessionId: split.session_id, amount: split.total });
}

// From the hourly job: splits nobody finished get their paid shares back.
export async function expireSplits() {
  const { data: due } = await db().from('splits').select('id').eq('status', 'open').lt('expires_at', new Date().toISOString()).limit(50);
  let n = 0;
  for (const sp of due || []) {
    const won = await db().from('splits').update({ status: 'refunded' }).eq('id', sp.id).eq('status', 'open').select();
    if (!won.data?.length) continue;
    const { data: shares } = await db().from('purchases').select('id, status, payment_intent').eq('split_id', sp.id).eq('package', 'share');
    for (const p of shares || []) {
      if (p.status === 'paid') await refund(p);
    }
    n++;
  }
  return n;
}

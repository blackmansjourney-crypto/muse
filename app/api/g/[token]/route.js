import { db, store, json, fail, body, appUrl, clean, cleanPhone, cleanEmail, signMany, download } from '@/lib/server';
import { entitlement, withSession, withComps, lineFor, refundStale, removeSessionFiles, ordered, packageFor, priceOf, checkoutPackage, CAP, GALLERY_DAYS } from '@/lib/core';
import { startCheckout, confirmCheckout } from '@/lib/pay';
import { openSplitFor, createSplit, expireSplits } from '@/lib/split';
import { conciergeReply, aiOn } from '@/lib/ai';
import { storyCopy, selfieCopy } from '@/lib/photos';
import { nightLabel } from '@/lib/stamp';
import { beaconFor } from '@/lib/beacon';
import { CONSENT_VERSION, cleanTip, TIP_PRESETS } from '@/lib/rules';
import { guard, logEvent } from '@/lib/log';
import { smsOn } from '@/lib/sms';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function load(token) {
  if (!token || token.length < 16) return null;
  const { data: session } = await db().from('sessions').select('*').eq('token', token).maybeSingle();
  if (!session) return null;
  const [{ data: venue }, { data: photographer }] = await Promise.all([
    db().from('venues').select('*').eq('id', session.venue_id).single(),
    db().from('photographers').select('display_name, work_url').eq('id', session.photographer_id).single(),
  ]);
  return { session, venue: withSession(venue, session), photographer: photographer || { display_name: 'Your photographer' } };
}

function gate(session) {
  if (session.status === 'revoked') return 'revoked';
  if (session.expires_at && new Date(session.expires_at) < new Date()) return 'expired';
  return null;
}

async function get_(req, { params }) {
  const { token } = await params;
  const ctx = await load(token);
  if (!ctx) return json({ state: 'gone' }, 404);
  const { session, venue, photographer } = ctx;
  const closed = gate(session);
  if (closed) return json({ state: closed, venue: { name: venue.name } });

  await refundStale([session.id]);
  // Opening the gallery (not the 5-second refresh) asks Stripe about any unfinished
  // payment from the last day, so a guest who paid and closed the page still gets unlocked.
  if (new URL(req.url).searchParams.get('check')) {
    const { data: open } = await db().from('purchases').select('stripe_session_id').eq('session_id', session.id).eq('status', 'pending').gte('created_at', new Date(Date.now() - 86400000).toISOString()).limit(3);
    for (const p of open || []) {
      if (p.stripe_session_id) await confirmCheckout(p.stripe_session_id).catch(() => false);
    }
    await expireSplits().catch(() => 0);
  }
  const sp = await openSplitFor(session.id);
  const [{ data: photosRaw }, { data: purchases }, { data: messages }] = await Promise.all([
    db().from('photos').select('*').eq('session_id', session.id).order('created_at', { ascending: true }),
    db().from('purchases').select('*').eq('session_id', session.id),
    db().from('messages').select('id, sender, body, created_at').eq('session_id', session.id).order('created_at', { ascending: true }).limit(200),
  ]);
  const ent = withComps(entitlement(venue, purchases || []), photosRaw);
  const { list, topId } = ordered(photosRaw || []);
  const owns = (p) => ent.hasAll || ent.unlocked.has(p.id);
  const paths = [];
  for (const p of list) paths.push(owns(p) ? p.display_path : p.preview_path, owns(p) ? p.original_path : null);
  if (venue.logo_path) paths.push(venue.logo_path);
  const heroPath = venue.hero_path || (venue.preview_paths || [])[0] || null;
  if (heroPath) paths.push(heroPath);
  if (session.free_photo_path) paths.push(session.free_photo_path);
  if (session.selfie_path) paths.push(session.selfie_path);
  const urls = await signMany(paths);

  let place = null;
  if (session.line_status === 'queued') {
    const line = await lineFor(venue.id);
    const waiting = line.filter((r) => r.line_status === 'queued');
    const i = waiting.findIndex((r) => r.id === session.id);
    place = i < 0 ? null : i + 1;
  }
  const refunded = (purchases || []).some((p) => p.status === 'refunded');

  return json({
    state: 'ok',
    session: {
      code: session.code,
      name: session.guest_name,
      hasPhone: !!session.phone,
      consented: !!session.consent_at,
      line: session.line_status,
      place,
      expiresAt: session.expires_at,
      night: nightLabel(session.created_at),
      freePhotoId: session.free_photo_id,
      igOk: session.ig_ok || null,
      freeUrl: session.free_photo_path ? urls[session.free_photo_path] || null : null,
      refunded,
      spot: session.spot,
      look: session.look,
      selfieUrl: session.selfie_path ? urls[session.selfie_path] || null : null,
      beacon: beaconFor(session.code),
    },
    venue: {
      name: venue.name,
      mode: venue.pricing_mode,
      logoUrl: venue.logo_path ? urls[venue.logo_path] || null : null,
      prices: { one: venue.price_one, three: venue.price_three, all: venue.price_all },
      freeStory: venue.free_story,
      homeBase: venue.home_base || null,
      heroUrl: heroPath ? urls[heroPath] || null : null,
      minAge: venue.min_age || 21,
      priceRetouch: venue.price_retouch || 0,
    },
    texts: smsOn(),
    photographer: { name: photographer.display_name, workUrl: photographer.work_url || null },
    photos: list.map((p, i) => ({
      id: p.id,
      n: i + 1,
      owned: owns(p),
      top: p.id === topId,
      url: urls[owns(p) ? p.display_path : p.preview_path] || null,
      file: owns(p) ? urls[p.original_path] || null : null,
      w: p.width,
      h: p.height,
      retouch: p.retouch || null,
    })),
    split: sp && !ent.hasAll ? {
      ways: sp.split.ways,
      total: sp.split.total,
      expiresAt: sp.split.expires_at,
      shares: sp.shares.map((x, i) => ({ n: i + 1, amount: x.amount, paid: x.status === 'paid', link: `${appUrl(req)}/p/${x.share_token}` })),
    } : null,
    tips: { presets: TIP_PRESETS, given: (purchases || []).filter((p) => p.status === 'paid').reduce((a, p) => a + (p.tip || 0), 0) },
    comped: ent.comped,
    hasAll: ent.hasAll,
    credits: ent.credits,
    messages: messages || [],
    concierge: aiOn(),
  });
}

async function post_(req, { params }) {
  const { token } = await params;
  const ctx = await load(token);
  if (!ctx) return fail('This link is no longer active.', 404);
  const { session, venue, photographer } = ctx;
  const b = await body(req);

  if (b.action === 'delete') {
    await removeSessionFiles(session.id);
    await db().from('sessions').delete().eq('id', session.id);
    await logEvent('guest_deleted_data', { photographerId: session.photographer_id, code: session.code });
    return json({ ok: true });
  }
  const closed = gate(session);
  if (closed) return fail('This gallery is closed.', 410);

  if (b.action === 'consent') {
    if (b.agree !== true) return fail('Tap yes to continue.');
    if (b.age !== true) return fail(`Confirm you are ${venue.min_age || 21} or older.`);
    const phone = cleanPhone(b.phone);
    if (!phone && !session.phone) return fail('Add a phone number so your photos can find you.');
    await db()
      .from('sessions')
      .update({
        consent_at: session.consent_at || new Date().toISOString(),
        consent_version: session.consent_version || CONSENT_VERSION,
        age_ok: true,
        status: session.status === 'pending' ? 'live' : session.status,
        guest_name: clean(b.name, 60) || session.guest_name,
        phone: phone || session.phone,
        email: cleanEmail(b.email) || session.email,
        expires_at: session.expires_at || new Date(Date.now() + GALLERY_DAYS * 86400000).toISOString(),
      })
      .eq('id', session.id);
    await logEvent('consent', { photographerId: session.photographer_id, sessionId: session.id, version: CONSENT_VERSION, source: session.source });
    return json({ ok: true });
  }

  if (!session.consent_at) return fail('Say yes first.', 403);

  if (b.action === 'message') {
    const text = clean(b.body, 500);
    if (!text) return fail('Write something first.');
    const { count } = await db()
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('session_id', session.id)
      .eq('sender', 'guest')
      .gt('created_at', new Date(Date.now() - 60000).toISOString());
    if ((count || 0) >= 8) return fail('Slow down a moment, then try again.', 429);
    await db().from('messages').insert({ session_id: session.id, sender: 'guest', body: text });
    if (aiOn()) {
      const [{ data: history }, { data: purchases }, { count: photoCount }] = await Promise.all([
        db().from('messages').select('sender, body, created_at').eq('session_id', session.id).order('created_at', { ascending: true }).limit(40),
        db().from('purchases').select('*').eq('session_id', session.id),
        db().from('photos').select('id', { count: 'exact', head: true }).eq('session_id', session.id).eq('hidden', false),
      ]);
      // Stay quiet when the photographer is already in the conversation.
      const live = (history || []).some((m) => m.sender === 'photographer' && Date.now() - new Date(m.created_at) < 180000);
      if (!live) {
        const reply = await conciergeReply({ venue, photographer, photoCount: photoCount || 0, ent: entitlement(venue, purchases || []), history: history || [] });
        if (reply) await db().from('messages').insert({ session_id: session.id, sender: 'assistant', body: reply });
      }
    }
    return json({ ok: true });
  }

  if (b.action === 'spot') {
    await db().from('sessions').update({ spot: clean(b.spot, 40), look: clean(b.look, 80) }).eq('id', session.id);
    return json({ ok: true });
  }

  if (b.action === 'selfie') {
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.image || ''));
    if (!m || m[2].length > 900000) return fail('That photo is too large. Try again.');
    let out;
    try {
      out = await selfieCopy(Buffer.from(m[2], 'base64'));
    } catch {
      return fail('Could not read that photo. Try again.');
    }
    const path = `sessions/${session.id}/selfie.jpg`;
    const up = await store().upload(path, out, { contentType: 'image/jpeg', upsert: true });
    if (up.error) return fail('Could not save that. Try again.', 500);
    await db().from('sessions').update({ selfie_path: path }).eq('id', session.id);
    return json({ ok: true });
  }

  if (b.action === 'confirm') {
    const ok = await confirmCheckout(String(b.checkoutId || ''));
    return json({ ok });
  }

  const { data: photos } = await db().from('photos').select('*').eq('session_id', session.id).eq('hidden', false);
  const { data: purchases } = await db().from('purchases').select('*').eq('session_id', session.id);
  const ent = withComps(entitlement(venue, purchases || []), photos);
  const valid = new Set((photos || []).map((p) => p.id));
  const picked = [...new Set(Array.isArray(b.photoIds) ? b.photoIds : [])].filter((id) => valid.has(id) && !ent.unlocked.has(id));

  if (b.action === 'retouch') {
    const photo = (photos || []).find((x) => x.id === b.photoId);
    if (!venue.price_retouch) return fail('Retouching is not offered here.');
    if (!photo || !(ent.hasAll || ent.unlocked.has(photo.id))) return fail('Unlock the photo first.');
    if (photo.retouch) return fail('A retouch is already on the way for this one.');
    const out = await startCheckout({ session, venue, pkg: 'retouch', amount: venue.price_retouch, photoIds: [photo.id], prepaid: false, base: appUrl(req) });
    if (out.error) return fail(out.error, 502);
    return json({ url: out.url });
  }

  if (b.action === 'tip') {
    // A tip on its own: after they have bought, or when the venue covers the photos.
    const tip = cleanTip(b.tip);
    if (!tip) return fail('Pick a tip amount.');
    if (!session.consent_at || !(photos || []).length) return fail('Tips open once your photos arrive.');
    const out = await startCheckout({ session, venue, pkg: 'tip', amount: 0, photoIds: [], prepaid: false, base: appUrl(req), tip });
    if (out.error) return fail(out.error, 502);
    return json({ url: out.url });
  }

  if (b.action === 'split') {
    if (ent.hasAll) return fail('Everything is already yours.');
    if (await openSplitFor(session.id)) return json({ ok: true });
    const pkg = checkoutPackage(venue, picked.length, b.package === 'all');
    const out = await createSplit({ session, venue, pkg, photoIds: picked, ways: Number(b.ways) || 2 });
    if (out.error) return fail(out.error, 500);
    return json({ ok: true });
  }

  if (b.action === 'split_cancel') {
    const sp = await openSplitFor(session.id);
    if (!sp) return json({ ok: true });
    if (sp.shares.some((x) => x.status === 'paid')) return fail('Someone already paid their share, so this split stays open.');
    await db().from('purchases').delete().eq('split_id', sp.split.id).eq('status', 'pending');
    await db().from('splits').delete().eq('id', sp.split.id);
    return json({ ok: true });
  }

  if (b.action === 'checkout') {
    if (ent.hasAll) return fail('Everything is already yours.');
    const pkg = checkoutPackage(venue, picked.length, b.package === 'all');
    const out = await startCheckout({
      session,
      venue,
      pkg,
      amount: priceOf(venue, pkg),
      photoIds: pkg === 'all' ? [] : picked,
      prepaid: false,
      base: appUrl(req),
      tip: cleanTip(b.tip),
    });
    if (out.error) return fail(out.error, 502);
    return json({ url: out.url });
  }

  if (b.action === 'redeem') {
    if (!picked.length) return fail('Pick your photos first.');
    if (picked.length > ent.credits) return fail(`Your package covers ${ent.credits} more.`);
    let rest = [...picked];
    for (const p of (purchases || []).filter((x) => x.status === 'paid' && CAP[x.package])) {
      const room = CAP[p.package] - (p.photo_ids || []).length;
      if (room <= 0 || !rest.length) continue;
      const take = rest.splice(0, room);
      await db().from('purchases').update({ photo_ids: [...(p.photo_ids || []), ...take] }).eq('id', p.id);
    }
    return json({ ok: true });
  }

  if (b.action === 'free') {
    if (!venue.free_story) return fail('Not available here.');
    if (session.free_photo_id) return json({ ok: true });
    const photo = (photos || []).find((p) => p.id === b.photoId);
    if (!photo) return fail('Pick a photo.');
    const out = await storyCopy(await download(photo.display_path), { venue: venue.name, date: nightLabel(session.created_at) });
    const path = `sessions/${session.id}/free/${photo.id}.jpg`;
    const up = await store().upload(path, out, { contentType: 'image/jpeg', upsert: true });
    if (up.error) return fail('Could not prepare that one. Try again.', 500);
    await db().from('sessions').update({ free_photo_id: photo.id, free_photo_path: path, ig_ok: session.ig_ok || 'free' }).eq('id', session.id).is('free_photo_id', null);
    return json({ ok: true });
  }

  if (b.action === 'instagram') {
    // Their choice for all photos. The free Story photo stays OK to post: that was the deal for taking it.
    const ig_ok = b.on ? 'all' : session.free_photo_id ? 'free' : null;
    await db().from('sessions').update({ ig_ok }).eq('id', session.id);
    return json({ ok: true });
  }

  return fail('Unknown request.');
}

export const GET = guard('g/token GET', get_);
export const POST = guard('g/token POST', post_);

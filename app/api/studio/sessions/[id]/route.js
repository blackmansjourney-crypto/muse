import { db, store, json, fail, body, appUrl, clean, requirePhotographer, signMany, download } from '@/lib/server';
import { entitlement, removeSessionFiles, ordered, GALLERY_DAYS } from '@/lib/core';
import { withSession, withComps, PRICING_MODES } from '@/lib/rules';
import { processPhoto, previewFrom, hamming, watermarkId } from '@/lib/photos';
import { sendEmail } from '@/lib/email';
import { sendSms } from '@/lib/sms';
import { guard, logEvent } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function own(req, params) {
  const { me, error } = await requirePhotographer(req);
  if (error) return { error };
  const { id } = await params;
  const { data: session } = await db().from('sessions').select('*').eq('id', id).eq('photographer_id', me.id).maybeSingle();
  if (!session) return { error: fail('Session not found.', 404) };
  const { data: venue } = await db().from('venues').select('*').eq('id', session.venue_id).single();
  return { me, session, venue: withSession(venue, session) };
}

async function get_(req, { params }) {
  const ctx = await own(req, params);
  if (ctx.error) return ctx.error;
  const { session, venue, me } = ctx;
  const [{ data: photos }, { data: purchases }, { data: messages }] = await Promise.all([
    db().from('photos').select('*').eq('session_id', session.id).order('created_at', { ascending: true }),
    db().from('purchases').select('*').eq('session_id', session.id).in('status', ['paid', 'refunded']),
    db().from('messages').select('id, sender, body, created_at').eq('session_id', session.id).order('created_at', { ascending: true }).limit(200),
  ]);
  const urls = await signMany((photos || []).map((p) => p.preview_path));
  const ent = withComps(entitlement(venue, purchases || []), photos);
  const { topId } = ordered(photos || []);
  return json({
    me: { name: me.display_name },
    session: {
      id: session.id,
      code: session.code,
      name: session.guest_name,
      phone: session.phone,
      email: session.email,
      status: session.status,
      source: session.source,
      consented: !!session.consent_at,
      line: session.line_status,
      link: `${appUrl(req)}/g/${session.token}`,
      expiresAt: session.expires_at,
      freeClaimed: !!session.free_photo_id,
      igOk: session.ig_ok || null,
      spot: session.spot,
      look: session.look,
      notes: session.notes || '',
    },
    venue: { id: venue.id, name: venue.name, mode: venue.pricing_mode, venueMode: venue.venue_pricing_mode, custom: !!venue.custom, watermark: venue.watermark || 'center', venueWatermark: venue.venue_watermark || 'center', prices: { one: venue.price_one, three: venue.price_three, all: venue.price_all }, priceRetouch: venue.price_retouch || 0 },
    photos: (photos || []).map((p, i) => ({
      id: p.id,
      n: i + 1,
      url: urls[p.preview_path] || null,
      flags: p.flags || [],
      similar: !!p.dup_of,
      hidden: p.hidden,
      top: p.id === topId,
      owned: ent.hasAll || ent.unlocked.has(p.id),
      score: p.score,
      retouch: p.retouch || null,
      comp: !!p.comp,
      watermark: p.watermark || null,
    })),
    purchases: (purchases || []).map((p) => ({ id: p.id, package: p.package, amount: p.amount, tip: p.tip || 0, status: p.status, prepaid: p.prepaid })),
    messages: messages || [],
  });
}

async function post_(req, { params }) {
  const ctx = await own(req, params);
  if (ctx.error) return ctx.error;
  const { session, venue, me } = ctx;
  const b = await body(req);
  const upd = (row) => db().from('sessions').update(row).eq('id', session.id);

  switch (b.action) {
    case 'pricing': {
      // Change what this one guest pays without touching the venue's settings. 'venue' goes back to the venue's.
      const cents = (v) => (v === '' || v === null || v === undefined ? null : Math.max(0, Math.min(100000, Math.round(Number(v)))));
      const row = b.mode === 'venue'
        ? { pricing_mode: null, price_one: null, price_three: null, price_all: null }
        : {
            pricing_mode: PRICING_MODES.includes(b.mode) ? b.mode : 'guest_pays',
            price_one: cents(b.price_one),
            price_three: cents(b.price_three),
            price_all: cents(b.price_all),
          };
      const r = await upd(row);
      if (r.error) return fail(/column/.test(r.error.message) ? 'Per-guest pricing needs the latest database update.' : 'Could not change the price.', 500);
      await logEvent('session_pricing', { sessionId: session.id, photographerId: me.id, mode: row.pricing_mode || 'venue' });
      return json({ ok: true });
    }
    case 'watermark': {
      // Change the watermark for this guest and redo the previews they have already been sent.
      const style = b.style === 'venue' ? null : watermarkId(b.style);
      const r = await upd({ watermark: style });
      if (r.error) return fail(/column/.test(r.error.message) ? 'Watermark choice needs the latest database update.' : 'Could not change the watermark.', 500);
      const use = style || venue.venue_watermark || 'center';
      const { data: list } = await db().from('photos').select('id, display_path, preview_path, watermark').eq('session_id', session.id).is('watermark', null);
      let logo = null;
      if (venue.logo_path) logo = await download(venue.logo_path).catch(() => null);
      let redone = 0;
      for (const p of list || []) {
        try {
          const pv = await previewFrom(await download(p.display_path), logo, { style: use, venue: venue.name });
          const up = await store().upload(p.preview_path, pv, { contentType: 'image/jpeg', upsert: true });
          if (!up.error) redone++;
        } catch {}
      }
      return json({ ok: true, redone, total: (list || []).length });
    }
    case 'photos': {
      // Settings for one photo or a selected group: watermark, free or charged, shown or hidden.
      const ids = Array.isArray(b.ids) ? b.ids.map(String).slice(0, 300) : [];
      if (!ids.length) return fail('Pick at least one photo.');
      const { data: list } = await db().from('photos').select('id, display_path, preview_path, watermark').eq('session_id', session.id).in('id', ids);
      if (!list?.length) return fail('Those photos are not in this session.', 404);
      const row = {};
      if (b.price === 'free') row.comp = true;
      if (b.price === 'charge') row.comp = false;
      if (b.show === 'hide') row.hidden = true;
      if (b.show === 'show') row.hidden = false;
      let look;
      if (b.watermark === 'session') look = null;
      else if (b.watermark) look = watermarkId(b.watermark);
      if (look !== undefined) row.watermark = look;
      if (Object.keys(row).length) {
        const r = await db().from('photos').update(row).eq('session_id', session.id).in('id', list.map((p) => p.id));
        if (r.error) return fail(/column/.test(r.error.message) ? 'Photo settings need the latest database update.' : 'Could not save those settings.', 500);
      }
      let redone = 0;
      if (look !== undefined) {
        const style = look || venue.watermark || 'center';
        let logo = null;
        if (venue.logo_path) logo = await download(venue.logo_path).catch(() => null);
        for (const p of list) {
          try {
            const pv = await previewFrom(await download(p.display_path), logo, { style, venue: venue.name });
            const up = await store().upload(p.preview_path, pv, { contentType: 'image/jpeg', upsert: true });
            if (!up.error) redone++;
          } catch {}
        }
      }
      await logEvent('photo_settings', { sessionId: session.id, photographerId: me.id, count: list.length, ...row });
      return json({ ok: true, count: list.length, redone });
    }
    case 'comp': {
      // Give one photo away free (or take that back, if nobody has paid for it).
      const r = await db().from('photos').update({ comp: !!b.comp }).eq('id', b.photoId).eq('session_id', session.id);
      if (r.error) return fail(/column/.test(r.error.message) ? 'Free photos need the latest database update.' : 'Could not change that photo.', 500);
      return json({ ok: true });
    }
    case 'photo': {
      const key = String(b.clientKey || '');
      const path = String(b.path || '');
      if (!key || !path.startsWith(`sessions/${session.id}/orig/`)) return fail('Bad upload.');
      const { data: existing } = await db().from('photos').select('id').eq('session_id', session.id).eq('client_key', key).maybeSingle();
      if (existing) return json({ id: existing.id, duplicate: true });
      let original, logo = null;
      try {
        original = await download(path);
      } catch {
        return fail('The file did not arrive. Try again.', 409);
      }
      if (venue.logo_path) {
        try {
          logo = await download(venue.logo_path);
        } catch {}
      }
      let out;
      try {
        out = await processPhoto(original, logo, { style: venue.watermark, venue: venue.name });
      } catch {
        return fail('That file is not a photo MUSE can read. Use JPEG or PNG.', 415);
      }
      const stem = path.split('/').pop().replace(/\.\w+$/, '');
      const previewPath = `sessions/${session.id}/preview/${stem}.jpg`;
      const displayPath = `sessions/${session.id}/display/${stem}.jpg`;
      const ups = await Promise.all([
        store().upload(previewPath, out.preview, { contentType: 'image/jpeg', upsert: true }),
        store().upload(displayPath, out.display, { contentType: 'image/jpeg', upsert: true }),
      ]);
      if (ups.some((u) => u.error)) return fail('Could not store the preview. Try again.', 500);
      const { data: others } = await db().from('photos').select('id, phash').eq('session_id', session.id);
      const twin = (others || []).find((o) => hamming(o.phash, out.phash) <= 5);
      const ins = await db()
        .from('photos')
        .insert({
          session_id: session.id,
          client_key: key,
          original_path: path,
          preview_path: previewPath,
          display_path: displayPath,
          width: out.width,
          height: out.height,
          score: out.score,
          flags: out.flags,
          phash: out.phash,
          dup_of: twin?.id || null,
        })
        .select('id')
        .single();
      if (ins.error) {
        // Two tries landed at once: the first one won, so this is not a new photo.
        const { data: again } = await db().from('photos').select('id').eq('session_id', session.id).eq('client_key', key).maybeSingle();
        if (again) return json({ id: again.id, duplicate: true });
        return fail('Could not save the photo. Try again.', 500);
      }
      await upd({ expires_at: new Date(Date.now() + GALLERY_DAYS * 86400000).toISOString() });
      if (session.phone && !session.sms_ready_at) {
        await upd({ sms_ready_at: new Date().toISOString() });
        await sendSms(session.phone, `Your photos from ${venue.name} are landing now: ${appUrl(req)}/g/${session.token}`);
        await logEvent('first_photo', { photographerId: me.id, sessionId: session.id });
      }
      if (session.email && !session.ready_email_at) {
        await upd({ ready_email_at: new Date().toISOString() });
        await sendEmail({
          to: session.email,
          subject: `Your photos from ${venue.name}`,
          heading: 'Your night, in frame.',
          lines: [`${me.display_name} just sent your first photo. More will appear on the same page as they are shot. The gallery stays up for ${GALLERY_DAYS} days.`],
          button: 'Open my gallery',
          url: `${appUrl(req)}/g/${session.token}`,
        });
      }
      return json({ id: ins.data.id, flags: out.flags, similar: !!twin });
    }
    case 'retouch_upload': {
      const path = String(b.path || '');
      if (!path.startsWith(`sessions/${session.id}/orig/`)) return fail('Bad upload.');
      const { data: p } = await db().from('photos').select('*').eq('id', b.photoId).eq('session_id', session.id).maybeSingle();
      if (!p) return fail('Photo not found.', 404);
      let out;
      try {
        let logo = null;
        if (venue.logo_path) logo = await download(venue.logo_path).catch(() => null);
        out = await processPhoto(await download(path), logo, { style: venue.watermark, venue: venue.name });
      } catch {
        return fail('That file is not a photo MUSE can read. Use JPEG or PNG.', 415);
      }
      const ups = await Promise.all([
        store().upload(p.preview_path, out.preview, { contentType: 'image/jpeg', upsert: true }),
        store().upload(p.display_path, out.display, { contentType: 'image/jpeg', upsert: true }),
      ]);
      if (ups.some((u) => u.error)) return fail('Could not store the retouch. Try again.', 500);
      await db().from('photos').update({ original_path: path, width: out.width, height: out.height, retouch: 'done' }).eq('id', p.id);
      if (p.original_path !== path) await store().remove([p.original_path]);
      await db().from('messages').insert({ session_id: session.id, sender: 'photographer', body: 'Your retouched edit is in. Open the photo again to save the new version.' });
      await logEvent('retouch_delivered', { photographerId: me.id, sessionId: session.id });
      return json({ ok: true });
    }
    case 'notes': {
      // Private to the photographer. The guest page never reads this column.
      const r = await upd({ notes: clean(b.notes, 2000) });
      if (r.error) return fail('Could not save the note.', 500);
      return json({ ok: true });
    }
    case 'hide': {
      await db().from('photos').update({ hidden: b.hidden !== false }).eq('id', b.photoId).eq('session_id', session.id);
      return json({ ok: true });
    }
    case 'delete_photo': {
      const { data: p } = await db().from('photos').select('*').eq('id', b.photoId).eq('session_id', session.id).maybeSingle();
      if (p) {
        await store().remove([p.original_path, p.preview_path, p.display_path]);
        await db().from('photos').delete().eq('id', p.id);
      }
      return json({ ok: true });
    }
    case 'message': {
      const text = clean(b.body, 500);
      if (!text) return fail('Write something first.');
      await db().from('messages').insert({ session_id: session.id, sender: 'photographer', body: text });
      return json({ ok: true });
    }
    case 'gift': {
      await logEvent('gift', { photographerId: me.id, sessionId: session.id });
      await db().from('purchases').insert({ session_id: session.id, package: 'all', amount: 0, status: 'paid', paid_at: new Date().toISOString() });
      return json({ ok: true });
    }
    case 'call_up': {
      await upd({ line_status: 'up' });
      const texted = await sendSms(session.phone, `You're up for your MUSE photos at ${venue.name}. Find ${me.display_name}${venue.home_base ? ' ' + venue.home_base : ''} and hold up your screen. Your number is ${session.code}.`);
      return json({ ok: true, texted });
    }
    case 'line_done':
      await upd({ line_status: 'done' });
      return json({ ok: true });
    case 'close':
      await upd({ status: 'closed', line_status: session.line_status ? 'done' : null });
      return json({ ok: true });
    case 'reopen':
      await upd({ status: session.consent_at ? 'live' : 'pending' });
      return json({ ok: true });
    case 'revoke':
      await upd({ status: 'revoked', line_status: session.line_status ? 'done' : null });
      await logEvent('revoked', { photographerId: me.id, sessionId: session.id, code: session.code });
      return json({ ok: true });
    case 'delete': {
      await removeSessionFiles(session.id);
      await db().from('sessions').delete().eq('id', session.id);
      await logEvent('session_deleted', { photographerId: me.id, code: session.code });
      return json({ ok: true });
    }
    default:
      return fail('Unknown request.');
  }
}

export const GET = guard('studio/sessions/id GET', get_);
export const POST = guard('studio/sessions/id POST', post_);

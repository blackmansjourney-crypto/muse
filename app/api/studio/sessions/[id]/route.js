import { db, store, json, fail, body, appUrl, clean, requirePhotographer, signMany, download } from '@/lib/server';
import { entitlement, removeSessionFiles, ordered, GALLERY_DAYS } from '@/lib/core';
import { processPhoto, hamming } from '@/lib/photos';
import { sendEmail } from '@/lib/email';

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
  return { me, session, venue };
}

export async function GET(req, { params }) {
  const ctx = await own(req, params);
  if (ctx.error) return ctx.error;
  const { session, venue, me } = ctx;
  const [{ data: photos }, { data: purchases }, { data: messages }] = await Promise.all([
    db().from('photos').select('*').eq('session_id', session.id).order('created_at', { ascending: true }),
    db().from('purchases').select('*').eq('session_id', session.id).in('status', ['paid', 'refunded']),
    db().from('messages').select('id, sender, body, created_at').eq('session_id', session.id).order('created_at', { ascending: true }).limit(200),
  ]);
  const urls = await signMany((photos || []).map((p) => p.preview_path));
  const ent = entitlement(venue, purchases || []);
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
      spot: session.spot,
      look: session.look,
    },
    venue: { id: venue.id, name: venue.name, mode: venue.pricing_mode },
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
    })),
    purchases: (purchases || []).map((p) => ({ id: p.id, package: p.package, amount: p.amount, status: p.status, prepaid: p.prepaid })),
    messages: messages || [],
  });
}

export async function POST(req, { params }) {
  const ctx = await own(req, params);
  if (ctx.error) return ctx.error;
  const { session, venue, me } = ctx;
  const b = await body(req);
  const upd = (row) => db().from('sessions').update(row).eq('id', session.id);

  switch (b.action) {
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
        out = await processPhoto(original, logo);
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
      if (session.email && !session.ready_email_at) {
        await upd({ ready_email_at: new Date().toISOString() });
        await sendEmail({
          to: session.email,
          subject: `Your photos from ${venue.name}`,
          heading: 'Caught tonight.',
          lines: [`${me.display_name} just sent your first photo. More will appear on the same page as they are shot. The gallery stays up for ${GALLERY_DAYS} days.`],
          button: 'Open my gallery',
          url: `${appUrl(req)}/g/${session.token}`,
        });
      }
      return json({ id: ins.data.id, flags: out.flags, similar: !!twin });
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
      await db().from('purchases').insert({ session_id: session.id, package: 'all', amount: 0, status: 'paid', paid_at: new Date().toISOString() });
      return json({ ok: true });
    }
    case 'call_up':
      await upd({ line_status: 'up' });
      return json({ ok: true });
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
      return json({ ok: true });
    case 'delete': {
      await removeSessionFiles(session.id);
      await db().from('sessions').delete().eq('id', session.id);
      return json({ ok: true });
    }
    default:
      return fail('Unknown request.');
  }
}

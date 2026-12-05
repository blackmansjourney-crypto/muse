import { db, store, json, fail, body, sha, requirePhotographer } from '@/lib/server';
import { guard } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Hands the studio a one-time link to upload a file straight into private storage.
async function post_(req) {
  const { me, error } = await requirePhotographer(req);
  if (error) return error;
  const b = await body(req);
  const ext = ['jpg', 'jpeg', 'png', 'webp', 'svg'].includes(String(b.ext || '').toLowerCase()) ? String(b.ext).toLowerCase() : 'jpg';
  let path;
  if (b.kind === 'logo') {
    path = `logos/${me.id}/${Date.now()}.${ext}`;
  } else if (b.kind === 'preview') {
    if (ext === 'svg') return fail('Preview photos must be photos.');
    path = `previews/${me.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  } else if (b.kind === 'hero') {
    if (ext === 'svg') return fail('The hero image must be a photo.');
    path = `heroes/${me.id}/${Date.now()}.${ext}`;
  } else {
    if (ext === 'svg') return fail('Photos must be JPEG or PNG.');
    const { data: s } = await db().from('sessions').select('id').eq('id', b.sessionId).eq('photographer_id', me.id).maybeSingle();
    if (!s) return fail('Session not found.', 404);
    if (!b.clientKey) return fail('Missing file key.');
    const { data: done } = await db().from('photos').select('id').eq('session_id', s.id).eq('client_key', String(b.clientKey)).maybeSingle();
    if (done) return json({ done: true });
    path = `sessions/${s.id}/orig/${sha(b.clientKey)}.${ext}`;
  }
  const { data, error: e } = await store().createSignedUploadUrl(path, { upsert: true });
  // If the file is already there from an earlier try, skip straight to processing.
  if (e || !data?.token) return json({ path, skipUpload: true });
  return json({ path, token: data.token });
}

export const POST = guard('studio/upload-url POST', post_);

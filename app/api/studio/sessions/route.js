import { db, json, fail, body, clean, cleanPhone, cleanEmail, newToken, newCode, requirePhotographer } from '@/lib/server';
import { guard } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function post_(req) {
  const { me, error } = await requirePhotographer(req);
  if (error) return error;
  const b = await body(req);
  const { data: venue } = await db().from('venues').select('id').eq('id', b.venueId).eq('photographer_id', me.id).maybeSingle();
  if (!venue) return fail('Pick a venue first.');
  const filled = b.mode === 'photographer';
  const ins = await db()
    .from('sessions')
    .insert({
      photographer_id: me.id,
      venue_id: venue.id,
      token: newToken(),
      code: newCode(),
      source: filled ? 'photographer' : 'guest',
      guest_name: filled ? clean(b.name, 60) : null,
      phone: filled ? cleanPhone(b.phone) : null,
      email: filled ? cleanEmail(b.email) : null,
    })
    .select()
    .single();
  if (ins.error) return fail('Could not create the session.', 500);
  return json({ id: ins.data.id, token: ins.data.token });
}

export const POST = guard('studio/sessions POST', post_);

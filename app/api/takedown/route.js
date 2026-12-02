import { db, json, fail, body, clean } from '@/lib/server';
import { guard, logEvent } from '@/lib/log';
import { sendEmail } from '@/lib/email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Anyone can ask for a photo to come down, whether or not they were the guest.
export const POST = guard('takedown POST', async (req) => {
  const b = await body(req);
  const contact = clean(b.contact, 160);
  const detail = clean(b.detail, 1500);
  if (!contact) return fail('Add a phone number or email so we can reach you.');
  if (!detail) return fail('Tell us which photo and why.');
  const { count } = await db().from('takedowns').select('id', { count: 'exact', head: true }).gt('created_at', new Date(Date.now() - 3600000).toISOString());
  if ((count || 0) > 30) return fail('Too many requests right now. Email us instead.', 429);
  const ins = await db().from('takedowns').insert({ name: clean(b.name, 80), contact, venue: clean(b.venue, 80), night: clean(b.night, 40), detail }).select('id').single();
  if (ins.error) return fail('Could not send that. Try again.', 500);
  await logEvent('takedown_requested', { takedown: ins.data.id });
  const to = process.env.ALERT_EMAIL || (process.env.ADMIN_EMAILS || 'xavier@atcheofficial.com').split(',')[0].trim();
  await sendEmail({ to, subject: 'MUSE takedown request', heading: 'Takedown request.', lines: [`From: ${clean(b.name, 80) || 'no name'} · ${contact}`, `Venue / night: ${clean(b.venue, 80) || '—'} · ${clean(b.night, 40) || '—'}`, detail, 'Open the studio to act on it. Aim to respond within 24 hours.'] });
  return json({ ok: true });
});

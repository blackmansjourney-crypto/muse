import { db, json, fail, body, clean } from '@/lib/server';
import { guard, logEvent } from '@/lib/log';
import { sendEmail } from '@/lib/email';
import { briefType, cleanAnswers, briefText, BRIEF_TYPES } from '@/lib/brief';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Public: a client sends their pre-shoot brief. Saved, then emailed to Xavier.
export const POST = guard('brief POST', async (req) => {
  const b = await body(req);
  if (b.website) return json({ ok: true }); // honeypot: bots fill every field
  const type = briefType(b.type);
  const name = clean(b.name, 80);
  const contact = clean(b.contact, 160);
  const handle = clean(b.handle, 60);
  const answers = cleanAnswers(type, b.answers);
  if (!name) return fail('Add your name.');
  if (!contact) return fail('Add a phone number or email so we can reach you.');
  if (!answers) return fail('Answer at least one question.');
  const since = new Date(Date.now() - 3600000).toISOString();
  const { count } = await db().from('briefs').select('id', { count: 'exact', head: true }).gt('created_at', since);
  if ((count || 0) > 40) return fail('Too many briefs right now. Text or DM us instead.', 429);
  const job = clean(b.job, 60);
  const title = clean(b.title, 120);
  const ins = await db().from('briefs').insert({ type, job, title, name, handle, contact, answers }).select('id').single();
  if (ins.error) return fail('Could not send that. Try again.', 500);
  await logEvent('brief_received', { brief: ins.data.id, type });
  const to = process.env.ALERT_EMAIL || (process.env.ADMIN_EMAILS || 'xavier@atcheofficial.com').split(',')[0].trim();
  const text = briefText(type, answers, { name, handle, contact });
  await sendEmail({
    to,
    label: 'ATCHÉ · Brief',
    replyTo: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) ? contact : undefined,
    subject: `New brief: ${name}${title ? ' · ' + title : ''}`,
    heading: 'A brief came in.',
    lines: [`${BRIEF_TYPES[type].label}${title ? ' · ' + title : ''}${job ? ' · job ' + job : ''}`, 'Copy everything below into Video Lab › Their answers, and the brief fills in.', ...text.split('\n\n')],
  });
  return json({ ok: true });
});

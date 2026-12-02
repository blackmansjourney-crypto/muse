import { db, fail } from './server.js';
import { sendEmail } from './email.js';

// The activity log: who did what, when. Never throws, so logging can never break a guest's night.
export async function logEvent(kind, { photographerId = null, sessionId = null, ...detail } = {}) {
  try {
    await db().from('events').insert({ kind, photographer_id: photographerId, session_id: sessionId, detail });
  } catch {}
}

// Something broke. Record it and email an alert, at most one email every ten minutes.
export async function report(error, where) {
  const message = String(error?.message || error).slice(0, 500);
  console.error('[muse]', where, message);
  try {
    const { data: recent } = await db().from('events').select('id').eq('kind', 'error').gt('created_at', new Date(Date.now() - 600000).toISOString()).limit(1);
    await db().from('events').insert({ kind: 'error', detail: { where, message } });
    const to = process.env.ALERT_EMAIL || (process.env.ADMIN_EMAILS || 'xavier@atcheofficial.com').split(',')[0].trim();
    if (!recent?.length) {
      await sendEmail({ to, subject: 'MUSE needs a look: ' + where, heading: 'Something broke.', lines: [`Where: ${where}`, `What: ${message}`, 'Further errors in the next ten minutes are logged without another email.'] });
    }
  } catch {}
}

// Wraps an endpoint so an unexpected failure becomes a calm message for the guest and an alert for you.
export function guard(where, handler) {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (e) {
      await report(e, where);
      return fail('Something went wrong on our side. Try again in a moment.', 500);
    }
  };
}

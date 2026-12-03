import { db, store, json } from '@/lib/server';
import { aiOn } from '@/lib/ai';
import { smsOn } from '@/lib/sms';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// A quick "is everything plugged in" check. Says what is on and off; never shows a key.
export async function GET() {
  const checks = { database: false, storage: false };
  try {
    const { error } = await db().from('venues').select('id', { head: true, count: 'exact' }).limit(1);
    checks.database = !error;
  } catch {}
  try {
    const { error } = await store().list('', { limit: 1 });
    checks.storage = !error;
  } catch {}
  const key = process.env.STRIPE_SECRET_KEY || '';
  const out = {
    ok: checks.database && checks.storage,
    ...checks,
    payments: !key ? 'off' : key.startsWith('sk_live') ? 'LIVE' : 'test',
    email: !!process.env.RESEND_API_KEY,
    texts: smsOn(),
    concierge: aiOn(),
    dailyAutomation: !!(process.env.CRON_SECRET || process.env.CRON_KEY),
    appUrl: !!process.env.APP_URL,
  };
  return json(out, out.ok ? 200 : 503);
}

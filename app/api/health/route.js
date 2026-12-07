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
    payments: !key ? 'off' : key.trim().startsWith('sk_live') || key.trim().startsWith('rk_live') ? 'LIVE' : 'test',
    // Only the kind of key (like sk_live or pk_test), never the key itself.
    paymentsKey: !key ? 'none' : (key !== key.trim() ? 'has-spaces ' : '') + ((key.trim().match(/^(sk|rk|pk)_(live|test)_/) || [])[0]?.slice(0, -1) || 'not-a-stripe-key'),
    email: !!process.env.RESEND_API_KEY,
    texts: smsOn(),
    concierge: aiOn(),
    dailyAutomation: !!(process.env.CRON_SECRET || process.env.CRON_KEY),
    appUrl: !!process.env.APP_URL,
  };
  return json(out, out.ok ? 200 : 503);
}

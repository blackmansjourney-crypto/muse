import { NextResponse } from 'next/server';
import { db } from '@/lib/server';
import { sendEmail } from '@/lib/email';
import { guard } from '@/lib/log';

// Sends the studio sign-in link from MUSE itself (through Resend) instead of Supabase's default sender.
// If our own email is not set up, it answers { fallback: true } and the page uses Supabase's email.
export const POST = guard('auth/link', async (req) => {
  const b = await req.json().catch(() => ({}));
  const email = String(b.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: 'That email does not look right.' }, { status: 400 });
  if (!process.env.RESEND_API_KEY) return NextResponse.json({ fallback: true });
  const base = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, '');
  const { data, error } = await db().auth.admin.generateLink({ type: 'magiclink', email, options: { redirectTo: base + '/studio' } });
  const url = data?.properties?.action_link;
  if (error || !url) return NextResponse.json({ fallback: true });
  const ok = await sendEmail({ to: email, subject: 'Your MUSE sign-in', heading: 'Open the studio.', lines: ['Tap the button on this phone to sign in. The link works once and expires soon.', 'If you did not ask for this, ignore it.'], button: 'Sign in', url });
  return NextResponse.json(ok ? { sent: true } : { fallback: true });
});

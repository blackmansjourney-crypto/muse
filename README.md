# MUSE

Nightlife photos delivered to the guest's phone while the photographer is still in the room. Powered by ATCHÉ.

## What is in here

| Page | Who | What it does |
| --- | --- | --- |
| `/g/[token]` | Guest | Say yes, watch photos land live, pick, pay, save, message, delete data |
| `/v/[slug]` | Guest | The permanent venue code: choose a package, pre-pay, get in line, "You're up" |
| `/studio` | Photographer | Sign in, tonight's numbers, sessions, the line, venues |
| `/studio/s/[id]` | Photographer | One guest: code, uploads, photo flags, messages, text-the-link, revoke |

Runs on its own: photo scoring (soft / dark / near-duplicate), best frame first, watermarked previews,
AI concierge replies (optional), refund after 90 minutes with no photos, one reminder email,
deletion after 7 days, and a recap email each day.

## Set up (once)

1. **Supabase** → SQL Editor → paste all of `supabase/schema.sql` → Run.
2. **Supabase** → Authentication → URL Configuration → set Site URL to your app address and add
   `https://YOUR-APP/studio` to Redirect URLs.
3. **Vercel** → import this repo → add the environment variables below → Deploy.

| Variable | Needed | Where it comes from |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase → Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Supabase → Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Supabase → Settings → API (secret) |
| `STRIPE_SECRET_KEY` | yes | Stripe → Developers → API keys. Use the **test** key until the proof nights are done |
| `APP_URL` | yes | The address of the deployed app, e.g. `https://muse.atcheofficial.com` |
| `RESEND_API_KEY` | for email | Resend |
| `RESEND_FROM` | for email | e.g. `MUSE <photos@atcheofficial.com>` (domain verified in Resend) |
| `CRON_SECRET` | for daily automation | Any long random string |
| `ALLOWED_PHOTOGRAPHER_EMAILS` | optional | Comma-separated. Defaults to `xavier@atcheofficial.com` |
| `ANTHROPIC_API_KEY` | optional | Switches on the AI concierge |
| `STRIPE_WEBHOOK_SECRET` | optional | Stripe webhook to `/api/stripe/webhook` (`checkout.session.completed`) |

## First run

Open `/studio`, sign in by email link, add a venue under **Venues** (this also gives you the permanent code
to print), then tap **New session**.

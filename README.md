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

## Tests

```
npm install
npm test              # 52 quick checks: prices, what a guest owns, photo pipeline, concierge, email
npm run test:hosted   # walks the real flow on a deployed build with made-up guests and photos
```

`test:hosted` reads `BASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and
`SUPABASE_SERVICE_ROLE_KEY` from `.env.local` (never committed). It signs in as the studio email,
creates Guest A and Guest B, uploads three photos, retries one, checks the two guests cannot see each
other's photos, checks nothing unlocks without payment, revokes access, and cleans up. It opens Stripe
checkout only to confirm test mode and never pays.

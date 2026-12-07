-- MUSE v1 database. Paste this whole file into Supabase > SQL Editor > Run. Safe to run twice.

create extension if not exists pgcrypto;

create table if not exists photographers (
  id uuid primary key,
  email text unique not null,
  display_name text not null default 'Xavier',
  brand text not null default 'MUSE',
  created_at timestamptz not null default now()
);

create table if not exists venues (
  id uuid primary key default gen_random_uuid(),
  photographer_id uuid not null references photographers(id) on delete cascade,
  slug text unique not null,
  name text not null,
  logo_path text,
  pricing_mode text not null default 'guest_pays' check (pricing_mode in ('guest_pays','venue_comps','venue_pays')),
  price_one int not null default 800,
  price_three int not null default 1800,
  price_all int not null default 3500,
  free_story boolean not null default true,
  free_list boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  photographer_id uuid not null references photographers(id) on delete cascade,
  venue_id uuid not null references venues(id) on delete cascade,
  token text unique not null,
  code text not null,
  guest_name text,
  phone text,
  email text,
  source text not null default 'photographer' check (source in ('photographer','guest','menu')),
  status text not null default 'pending' check (status in ('pending','live','closed','revoked')),
  consent_at timestamptz,
  expires_at timestamptz,
  line_status text check (line_status in ('queued','up','done')),
  line_joined_at timestamptz,
  free_photo_id uuid,
  free_photo_path text,
  ready_email_at timestamptz,
  reminder_sent_at timestamptz,
  purged_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists sessions_photographer_idx on sessions (photographer_id, created_at desc);
create index if not exists sessions_line_idx on sessions (venue_id, line_status);

create table if not exists photos (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  client_key text not null,
  original_path text not null,
  preview_path text not null,
  display_path text not null,
  width int,
  height int,
  score real not null default 0,
  flags text[] not null default '{}',
  phash text,
  dup_of uuid,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  unique (session_id, client_key)
);
create index if not exists photos_session_idx on photos (session_id, created_at);

create table if not exists purchases (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  package text not null check (package in ('one','three','all')),
  amount int not null default 0,
  photo_ids uuid[] not null default '{}',
  status text not null default 'pending' check (status in ('pending','paid','refunded')),
  prepaid boolean not null default false,
  stripe_session_id text unique,
  payment_intent text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists purchases_session_idx on purchases (session_id);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  sender text not null check (sender in ('guest','photographer','assistant')),
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists messages_session_idx on messages (session_id, created_at);

-- Lock every table. The app talks to the database only from the server with the
-- service role key, so no public policy exists and the browser key can read nothing.
alter table photographers enable row level security;
alter table venues enable row level security;
alter table sessions enable row level security;
alter table photos enable row level security;
alter table purchases enable row level security;
alter table messages enable row level security;

-- Private storage for photos and logos. Files are only reachable through short-lived signed links.
insert into storage.buckets (id, name, public) values ('muse', 'muse', false)
on conflict (id) do nothing;

-- Finding people in line: where they are, what they look like, and where the photographer shoots.
alter table sessions add column if not exists spot text;
alter table sessions add column if not exists look text;
alter table sessions add column if not exists selfie_path text;
alter table venues add column if not exists home_base text;

-- Trust, upsells and scale (safe to run again).
alter table sessions add column if not exists consent_version text;
alter table sessions add column if not exists age_ok boolean;
alter table sessions add column if not exists sms_ready_at timestamptz;
alter table venues add column if not exists min_age int not null default 21;
alter table venues add column if not exists owner_key text unique;
alter table venues add column if not exists share_pct int not null default 0;
alter table venues add column if not exists hero_path text;
alter table venues add column if not exists price_retouch int not null default 0;
alter table photographers add column if not exists status text not null default 'active';
alter table photographers add column if not exists stripe_account_id text;
alter table photographers add column if not exists payouts_ready boolean not null default false;
alter table photos add column if not exists retouch text;
alter table purchases add column if not exists fee int not null default 0;
alter table purchases drop constraint if exists purchases_package_check;
alter table purchases add constraint purchases_package_check check (package in ('one','three','all','retouch'));

create table if not exists events (
  id bigint generated always as identity primary key,
  photographer_id uuid,
  session_id uuid,
  kind text not null,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists events_owner_idx on events (photographer_id, created_at desc);
create index if not exists events_kind_idx on events (kind, created_at desc);

create table if not exists takedowns (
  id uuid primary key default gen_random_uuid(),
  name text,
  contact text not null,
  venue text,
  night text,
  detail text not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

alter table events enable row level security;
alter table takedowns enable row level security;

-- Per-guest pricing (overrides the venue for one session) and single photos given away free.
alter table sessions add column if not exists pricing_mode text check (pricing_mode is null or pricing_mode in ('guest_pays','venue_comps','venue_pays'));
alter table sessions add column if not exists price_one int;
alter table sessions add column if not exists price_three int;
alter table sessions add column if not exists price_all int;
alter table photos add column if not exists comp boolean not null default false;

-- Watermark style: the venue's default and an optional per-guest choice.
alter table venues add column if not exists watermark text not null default 'center' check (watermark in ('tiled','band','film','center'));
alter table sessions add column if not exists watermark text check (watermark is null or watermark in ('tiled','band','film','center'));

-- A single photo can carry its own watermark; null means it follows the guest's (or venue's) choice.
alter table photos add column if not exists watermark text check (watermark is null or watermark in ('tiled','band','film','center'));

-- Private notes on a guest, seen only in the studio. Never sent to the guest page.
alter table sessions add column if not exists notes text;
-- One "your photos are still waiting" reminder per guest, the morning after.
alter table sessions add column if not exists nudge_sent_at timestamptz;
-- A link to the photographer's own work, shown on guest galleries.
alter table photographers add column if not exists work_url text;
-- Up to six preview photos per venue, shown on the home page and the venue's sign-up page.
alter table venues add column if not exists preview_paths text[] not null default '{}';

-- Tips for the photographer: added at checkout or on their own (package 'tip'). Tips never carry the platform fee.
alter table purchases add column if not exists tip integer not null default 0 check (tip >= 0 and tip <= 100000);
alter table purchases drop constraint if exists purchases_package_check;
alter table purchases add constraint purchases_package_check check (package = any (array['one','three','all','retouch','tip']));

-- 2026-12-06: Instagram consent. 'free' = OK to post the free Story photo (the deal for taking it), 'all' = OK to post any of their photos.
alter table public.sessions add column if not exists ig_ok text check (ig_ok in ('free','all'));

-- 2026-12-06: split payments. Each share is a purchase with package 'share'; when all are paid one $0 purchase unlocks the package.
create table if not exists public.splits (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  package text not null check (package in ('one','three','all')),
  photo_ids uuid[] not null default '{}',
  total integer not null check (total >= 0),
  ways integer not null check (ways between 2 and 6),
  status text not null default 'open' check (status in ('open','paid','refunded')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
alter table public.splits enable row level security;
create index if not exists splits_session_idx on public.splits(session_id);
alter table public.purchases add column if not exists split_id uuid references public.splits(id) on delete set null;
alter table public.purchases add column if not exists share_token text unique;
alter table public.purchases drop constraint if exists purchases_package_check;
alter table public.purchases add constraint purchases_package_check check (package in ('one','three','all','retouch','tip','share'));

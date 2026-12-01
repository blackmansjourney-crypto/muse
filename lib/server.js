import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';
import crypto from 'crypto';

export const BUCKET = 'muse';

let _db;
export function db() {
  if (!_db) {
    _db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return _db;
}
export const store = () => db().storage.from(BUCKET);

let _stripe;
export function stripe() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  if (!_stripe) _stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  return _stripe;
}

export function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}
export function fail(message, status = 400) {
  return json({ error: message }, status);
}
export function appUrl(req) {
  return (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, '');
}
export async function body(req) {
  try {
    return (await req.json()) || {};
  } catch {
    return {};
  }
}

export const newToken = () => crypto.randomBytes(18).toString('base64url');
export const newCode = () => 'ABCDEFGHJKLMNPRSTUVWXYZ'[crypto.randomInt(23)] + String(crypto.randomInt(1, 100));
export const sha = (s) => crypto.createHash('sha1').update(String(s)).digest('hex');
export const clean = (v, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '') || null;
export function cleanPhone(v) {
  const d = String(v || '').replace(/[^\d+]/g, '');
  if (d.replace(/\D/g, '').length < 7) return null;
  if (d.startsWith('+')) return d.slice(0, 16);
  return d.length === 10 ? '+1' + d : d.slice(0, 16);
}
export function cleanEmail(v) {
  const s = String(v || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s.slice(0, 160) : null;
}

// Photographer sign-in: the browser sends its Supabase session token, the server
// checks it and checks the email is on the allow list.
export async function requirePhotographer(req) {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return { error: fail('Sign in first.', 401) };
  const { data, error } = await db().auth.getUser(token);
  const user = data?.user;
  if (error || !user?.email) return { error: fail('Your sign-in expired. Sign in again.', 401) };
  const email = user.email.toLowerCase();
  const allowed = (process.env.ALLOWED_PHOTOGRAPHER_EMAILS || 'xavier@atcheofficial.com')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!allowed.includes(email)) return { error: fail('This account is not enabled for MUSE yet.', 403) };
  let { data: me } = await db().from('photographers').select('*').eq('id', user.id).maybeSingle();
  if (!me) {
    const ins = await db().from('photographers').insert({ id: user.id, email }).select().single();
    if (ins.error) return { error: fail('Could not set up your account: ' + ins.error.message, 500) };
    me = ins.data;
  }
  return { me };
}

export async function signMany(paths, seconds = 900) {
  const list = [...new Set(paths.filter(Boolean))];
  const out = {};
  if (!list.length) return out;
  const { data } = await store().createSignedUrls(list, seconds);
  for (const row of data || []) if (row?.signedUrl && row.path) out[row.path] = row.signedUrl;
  return out;
}

export async function download(path) {
  const { data, error } = await store().download(path);
  if (error || !data) throw new Error('Could not read ' + path);
  return Buffer.from(await data.arrayBuffer());
}

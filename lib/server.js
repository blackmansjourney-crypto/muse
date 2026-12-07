import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';
import crypto from 'crypto';
import { makeCode } from './rules.js';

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
  if (!_stripe) _stripe = new Stripe(process.env.STRIPE_SECRET_KEY.trim());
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
export const newCode = () => makeCode((n) => crypto.randomInt(n));
// A code nobody else in this photographer's open sessions is using, so typing it finds one guest.
export async function uniqueCode(photographerId) {
  const { data } = await db().from('sessions').select('code').eq('photographer_id', photographerId).in('status', ['pending', 'live']).limit(2000);
  const taken = new Set((data || []).map((r) => r.code));
  for (let i = 0; i < 20; i++) {
    const c = newCode();
    if (!taken.has(c)) return c;
  }
  return newCode();
}
export const sha = (s) => crypto.createHash('sha1').update(String(s)).digest('hex');
export { clean, cleanPhone, cleanEmail, cleanUrl } from './rules.js';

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
  const list = (v, d) => (v || d).toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);
  const admins = list(process.env.ADMIN_EMAILS, 'xavier@atcheofficial.com,xsnow1193@gmail.com');
  const allowed = [...admins, ...list(process.env.ALLOWED_PHOTOGRAPHER_EMAILS, '')];
  const trusted = allowed.includes(email);
  let { data: me } = await db().from('photographers').select('*').eq('id', user.id).maybeSingle();
  if (!me) {
    // Anyone can ask to join. Only listed emails start out switched on; everyone else waits for approval.
    const ins = await db().from('photographers').insert({ id: user.id, email, status: trusted ? 'active' : 'pending', display_name: email.split('@')[0].slice(0, 30) }).select().single();
    if (ins.error) return { error: fail('Could not set up your account: ' + ins.error.message, 500) };
    me = ins.data;
  }
  if (trusted && me.status !== 'active') {
    await db().from('photographers').update({ status: 'active' }).eq('id', me.id);
    me.status = 'active';
  }
  me.admin = admins.includes(email);
  if (me.status !== 'active') {
    return { error: json({ error: me.status === 'paused' ? 'This account is paused.' : 'Your request is in. You will get an email when your studio is switched on.', pending: true }, 403) };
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

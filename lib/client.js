import { createClient } from '@supabase/supabase-js';

let _supa;
export function supa() {
  if (!_supa) _supa = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  return _supa;
}

async function send(path, opts) {
  let res;
  try {
    res = await fetch(path, { cache: 'no-store', ...opts });
  } catch {
    throw new Error('No connection. Check your signal and try again.');
  }
  let data = null;
  try {
    data = await res.json();
  } catch {}
  if (!res.ok) {
    const e = new Error(data?.error || 'Something went wrong. Try again.');
    e.status = res.status;
    e.data = data;
    throw e;
  }
  return data;
}

// Guest and venue pages: no sign-in, the link itself is the key.
export function call(path, body) {
  return send(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
}

// Studio: sends the photographer's sign-in with every request.
export async function studio(path, body) {
  const { data } = await supa().auth.getSession();
  const headers = { authorization: 'Bearer ' + (data?.session?.access_token || '') };
  if (body) headers['content-type'] = 'application/json';
  return send(path, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined });
}

export const money = (cents) => '$' + (cents / 100).toFixed(cents % 100 ? 2 : 0);
export const first = (name) => (name || '').trim().split(/\s+/)[0] || '';

import { db, json, body, requirePhotographer } from '@/lib/server';
import { guard } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Auto-sort: turns the guest codes found in a roll of photos into that photographer's own sessions.
// A code belonging to anyone else's guest simply does not come back.
export const POST = guard('resolve POST', async (req) => {
  const { me, error } = await requirePhotographer(req);
  if (error) return error;
  const b = await body(req);
  const tokens = [...new Set(Array.isArray(b.tokens) ? b.tokens.map(String) : [])].slice(0, 200);
  if (!tokens.length) return json({ sessions: {} });
  const { data } = await db().from('sessions').select('id, token, code, guest_name, status').eq('photographer_id', me.id).in('token', tokens);
  const out = {};
  for (const s of data || []) if (s.status !== 'revoked') out[s.token] = { id: s.id, code: s.code, name: s.guest_name };
  return json({ sessions: out });
});

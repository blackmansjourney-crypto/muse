import { db, json, fail, requirePhotographer } from '@/lib/server';
import { lineFor } from '@/lib/core';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req) {
  const { me, error } = await requirePhotographer(req);
  if (error) return error;
  const venueId = new URL(req.url).searchParams.get('venueId');
  const { data: venue } = await db().from('venues').select('id').eq('id', venueId).eq('photographer_id', me.id).maybeSingle();
  if (!venue) return fail('Venue not found.', 404);
  const line = await lineFor(venue.id);
  return json({
    line: line.map((r) => ({ id: r.id, code: r.code, name: r.guest_name, status: r.line_status, paid: r.paid, package: r.package, joinedAt: r.line_joined_at })),
  });
}

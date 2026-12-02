import { db, json, fail, requirePhotographer, signMany } from '@/lib/server';
import { beaconFor } from '@/lib/beacon';
import { lineFor } from '@/lib/core';
import { guard } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function get_(req) {
  const { me, error } = await requirePhotographer(req);
  if (error) return error;
  const venueId = new URL(req.url).searchParams.get('venueId');
  const { data: venue } = await db().from('venues').select('id, home_base').eq('id', venueId).eq('photographer_id', me.id).maybeSingle();
  if (!venue) return fail('Venue not found.', 404);
  const line = await lineFor(venue.id);
  const urls = await signMany(line.map((r) => r.selfie_path));
  return json({
    homeBase: venue.home_base || null,
    line: line.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.guest_name,
      phone: r.phone,
      status: r.line_status,
      paid: r.paid,
      package: r.package,
      joinedAt: r.line_joined_at,
      spot: r.spot,
      look: r.look,
      selfieUrl: r.selfie_path ? urls[r.selfie_path] || null : null,
      beacon: beaconFor(r.code),
    })),
  });
}

export const GET = guard('studio/line GET', get_);

import Link from 'next/link';
import { Powered, Return } from '@/components/ui';
import { VenueSlides } from '@/components/slides';
import { db, signMany } from '@/lib/server';

export const dynamic = 'force-dynamic';

// Each venue's own preview photos, newest venues first, from photographers who are switched on.
async function venueSlides() {
  try {
    const { data: venues } = await db().from('venues').select('name, preview_paths, photographer_id, photographers!inner(status)').eq('photographers.status', 'active').order('created_at', { ascending: false }).limit(20);
    const list = (venues || []).flatMap((v) => (v.preview_paths || []).map((path) => ({ path, venue: v.name })));
    if (!list.length) return [];
    const urls = await signMany(list.map((x) => x.path), 3600);
    // Alternate venues so one room does not take over.
    const byVenue = {};
    for (const x of list) if (urls[x.path]) (byVenue[x.venue] ||= []).push({ url: urls[x.path], venue: x.venue });
    const out = [];
    const groups = Object.values(byVenue);
    for (let k = 0; out.length < 12 && groups.some((g) => g[k]); k++) for (const g of groups) if (g[k] && out.length < 12) out.push(g[k]);
    return out;
  } catch {
    return [];
  }
}

export default async function Home() {
  const slides = await venueSlides();
  return (
    <main className="screen">
      <VenueSlides slides={slides} />
      <div className="heroshade" aria-hidden="true" />
      <div className="row cap over"><span>Muse</span><span className="dim">Washington, DC</span></div>
      <div className="grow" />
      <div className="col over">
        <div className="rule" />
        <h1 className="display in">Your night,<br /><em>in frame.</em></h1>
        <p className="soft in2" style={{ margin: 0, maxWidth: 310 }}>
          The photographer at your venue sends your photos straight to your phone, before you leave. Only you can see them. Nothing gets posted without your OK.
        </p>
        <Return className="btn" />
        <div className="note in3">Got a code from your photographer or the venue? Point your phone camera at it.</div>
        <Link href="/studio" className="link cap dim in3" style={{ alignSelf: 'flex-start' }}>Photographer? Sign in →</Link>
        <Powered />
      </div>
    </main>
  );
}

import { Powered } from '@/components/ui';

export const metadata = { title: 'MUSE demo' };

const VENUES = [
  { name: 'Chi-Cha Lounge', line: 'Halloween, three friends at the bar', src: '/demo/chicha.jpg' },
  { name: 'Awakening', line: 'Jumpstart Monday, Yo Will on the decks', src: '/demo/awakening.jpg' },
  { name: 'Public Bar Live', line: 'Thanksgiving Eve, behind the bar', src: '/demo/publicbar.jpg' },
];

// Placeholder look: how a venue's photos feel in MUSE. Stand-in frames from the photographer's own shoots.
export default function Demo() {
  return (
    <main className="screen" style={{ gap: 36 }}>
      <div className="row cap"><span>Muse</span><span className="dim">Placeholder frames</span></div>
      {VENUES.map((v) => (
        <section key={v.name} className="col" style={{ gap: 12 }}>
          <div style={{ position: 'relative', aspectRatio: '4 / 5', overflow: 'hidden', background: '#141414' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v.src} alt={v.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            <div style={{ position: 'absolute', inset: 'auto 0 0 0', padding: '48px 18px 16px', background: 'linear-gradient(transparent, rgba(10,10,10,.85))' }}>
              <div className="cap">{v.name}</div>
              <div className="display" style={{ fontSize: 22 }}>{v.line}</div>
            </div>
          </div>
        </section>
      ))}
      <Powered />
    </main>
  );
}

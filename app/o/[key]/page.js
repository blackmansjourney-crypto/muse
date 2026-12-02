'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { call, money } from '@/lib/client';
import { Powered } from '@/components/ui';

const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');
const nice = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

export default function OwnerView() {
  const { key } = useParams();
  const [d, setD] = useState(null);
  useEffect(() => {
    call('/api/o/' + key).then(setD).catch(() => setD({ state: 'gone' }));
  }, [key]);
  if (!d) return <main className="screen"><div className="grow" /><div className="skel" style={{ height: 120 }} /></main>;
  if (d.state !== 'ok') {
    return (
      <main className="screen">
        <div className="grow" />
        <h1 className="display">Nothing<br /><em>here.</em></h1>
        <p className="soft">This link is not active. Ask your photographer for a new one.</p>
        <div className="grow" />
      </main>
    );
  }
  const t = d.total;
  return (
    <main className="screen wide" style={{ gap: 18 }}>
      <div className="row"><div><div className="cap">{d.venue.name} × Muse</div><Powered /></div><span className="cap dim">Last 60 days</span></div>
      <h2 className="display" style={{ fontSize: 44 }}>Your <em>nights.</em></h2>
      <div className="grid2">
        <div><div className="cap dim">Guests photographed</div><div className="num">{t.delivered}</div><div className="note">{t.guests} said yes</div></div>
        <div><div className="cap dim">Photos delivered</div><div className="num">{d.photosDelivered}</div><div className="note">to guests&rsquo; phones, same night</div></div>
        <div><div className="cap dim">Guests who bought</div><div className="num">{t.buyers}<span className="note"> · {pct(t.buyers, t.guests)}</span></div></div>
        <div><div className="cap dim">{t.sharePct ? `Your share · ${t.sharePct}%` : 'Guest sales'}</div><div className="num gold">{money(t.sharePct ? t.share : t.gross)}</div>{t.sharePct > 0 && <div className="note">of {money(t.gross)} in sales</div>}</div>
      </div>
      {d.venue.mode !== 'guest_pays' && <div className="note">Photos are complimentary to your guests at this venue, so sales will read zero.</div>}
      <div className="cap dim" style={{ marginTop: 8 }}>Night by night</div>
      {d.nights.length ? (
        <table className="tbl">
          <thead><tr className="cap dim"><th scope="col">Night</th><th scope="col">Guests</th><th scope="col">Got photos</th><th scope="col">Bought</th><th scope="col">Sales</th></tr></thead>
          <tbody>
            {d.nights.map((n) => (
              <tr key={n.night}><td>{nice(n.night)}</td><td>{n.guests}</td><td>{n.delivered}</td><td>{n.buyers}</td><td>{money(n.gross)}</td></tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="note">No nights yet. Numbers appear here the morning after the first shoot.</div>
      )}
      <div className="grow" />
      <div className="note">Numbers only. Guest names, phone numbers and photos are never shown here. Shot by {d.photographer}.</div>
    </main>
  );
}

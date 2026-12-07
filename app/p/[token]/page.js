'use client';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { call, money } from '@/lib/client';
import { Powered, usePoll } from '@/components/ui';

// A friend's share of a split. They see what it is for, pay their part, and get the photos
// here once everyone in the group has paid.
export default function Share() {
  const { token } = useParams();
  const api = `/api/p/${token}`;
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const first = useRef(true);

  const load = async () => {
    try {
      const q = first.current ? '?check=1' : '';
      first.current = false;
      setD(await call(api + q));
    } catch (e) {
      if (e.status === 404) setD({ state: 'gone' });
    }
  };
  useEffect(() => {
    const paid = new URLSearchParams(window.location.search).get('paid');
    if (!paid) return;
    window.history.replaceState(null, '', window.location.pathname);
    call(api, { action: 'confirm', checkoutId: paid }).then(load).catch(() => {});
  }, []);
  usePoll(load, 6000, d?.state !== 'gone', true);

  const pay = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await call(api, { action: 'pay' });
      if (r.url) return void (window.location.href = r.url);
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  if (!d) return <main className="screen"><div className="grow" /><div className="skel" style={{ height: 120 }} /></main>;
  if (d.state === 'gone') {
    return (
      <main className="screen">
        <div className="cap">MUSE</div>
        <div className="grow" />
        <h1 className="display" style={{ fontSize: 52 }}>Nothing<br /><em>here.</em></h1>
        <p className="soft">This split link is not active. Ask your friend for a new one.</p>
        <div className="grow" />
        <Powered />
      </main>
    );
  }

  const done = d.status === 'paid';
  const closed = d.status === 'refunded';
  const left = d.ways - d.paidCount;
  return (
    <main className="screen" style={{ gap: 16 }}>
      <div className="cap dim">{d.venue} · split {d.ways} ways</div>
      <h2 className="display" style={{ fontSize: 44 }}>{done ? <em>All yours.</em> : <>{d.guest}&rsquo;s<br /><em>photos.</em></>}</h2>
      <div className="hair" />
      <div className="strip">
        {d.photos.map((p) => (
          <div className="card in" key={p.id}>
            <div className="frame">
              {p.url ? <img src={p.url} alt={`Photo ${p.n}`} loading="lazy" /> : <div className="skel" style={{ position: 'absolute', inset: 0 }} />}
              <span className="cap tag">{p.n} / {d.photos.length}</span>
            </div>
            {done && p.file && <a className="pick on" href={`${p.file}&download=muse-${p.n}.jpg`}><span>Save full quality</span><span>↓</span></a>}
          </div>
        ))}
      </div>
      <div className="grow" />
      {closed ? (
        <div className="note">This split closed before everyone paid, so any share that was paid has been refunded.</div>
      ) : done ? (
        <div className="note">Everyone paid. Tap a photo&rsquo;s save button for the full-quality file.</div>
      ) : (
        <div className="col">
          <div className="row" style={{ borderTop: '1px solid var(--rule)', paddingTop: 14 }}>
            <span className="cap soft">Your share · {d.label}<br /><span className="dim">{money(d.total)} split {d.ways} ways</span></span>
            <span className="num gold">{money(d.amount)}</span>
          </div>
          <div className="note">
            {d.paid ? `You're in. ${left === 1 ? 'One more share' : `${left} more shares`} to go, then the photos unlock for everyone.` : `${d.paidCount} of ${d.ways} paid. The photos unlock for everyone once all ${d.ways} shares are in. If the group doesn't finish within a day, you get your money back.`}
          </div>
          {err && <div className="err">{err}</div>}
          {!d.paid && <button className="btn" disabled={busy} onClick={pay}>{busy ? 'Opening checkout' : `Pay my ${money(d.amount)} · Apple Pay or card`}</button>}
        </div>
      )}
      <Powered />
    </main>
  );
}

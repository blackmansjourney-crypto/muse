'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { call, money, first } from '@/lib/client';
import { Powered, Return, Legal } from '@/components/ui';
import { SPOTS } from '@/lib/beacon';

export default function VenueMenu() {
  const { slug } = useParams();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [pkg, setPkg] = useState('three');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [mine, setMine] = useState('');
  const [spot, setSpot] = useState('');
  const [look, setLook] = useState('');
  const [table, setTable] = useState('');
  const [age, setAge] = useState(false);

  useEffect(() => {
    call(`/api/v/${slug}`).then((d) => { setData(d); if (d?.venue?.freeList && d.venue.mode === 'guest_pays') setPkg('free'); }).catch(() => setData({ state: 'gone' }));
    const t = new URLSearchParams(window.location.search).get('t');
    if (t) {
      const label = 'Table ' + t.slice(0, 12);
      setTable(label);
      setSpot(label);
    }
    try {
      const saved = JSON.parse(localStorage.getItem('muse:' + slug) || 'null');
      if (saved && Date.now() - saved.at < 12 * 3600000) setMine(saved.token);
    } catch {}
  }, [slug]);

  if (!data) return <main className="screen"><div className="grow" /><div className="skel" style={{ height: 120 }} /></main>;
  if (data.state !== 'ok') {
    return (
      <main className="screen">
        <div className="row cap"><span>Muse</span></div>
        <div className="grow" />
        <h1 className="display">Nothing<br /><em>here.</em></h1>
        <p className="soft" style={{ margin: 0 }}>This code is not set up yet.</p>
        <div className="grow" />
        <Powered />
      </main>
    );
  }

  const { venue, photographer } = data;
  const who = first(photographer.name) || 'the photographer';
  const comped = venue.mode !== 'guest_pays';
  const options = comped
    ? []
    : [
        ...(venue.freeList ? [{ id: 'free', name: 'See them first', note: 'Pay after, only for the ones you love · paid guests go first', price: 0 }] : []),
        { id: 'one', name: 'One photo · skip the line', note: 'Your best frame, clean and full quality', price: venue.prices.one },
        { id: 'three', name: 'Any three', note: 'Pick your three once they arrive', price: venue.prices.three },
        { id: 'all', name: 'The whole night', note: 'Every photo of you, all night', price: venue.prices.all },
      ];
  const paying = !comped && pkg !== 'free';

  const join = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const r = await call(`/api/v/${slug}`, { agree: true, age, name, phone, spot, look, package: paying ? pkg : null });
      try {
        localStorage.setItem('muse:phone', phone);
        localStorage.setItem('muse:' + slug, JSON.stringify({ token: r.token, at: Date.now() }));
      } catch {}
      if (r.url) window.location.href = r.url;
      else router.push('/g/' + r.token);
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  };

  return (
    <main className="screen">
      <div className="hero" aria-hidden="true" style={venue.heroUrl ? { opacity: 0.45, backgroundImage: `url(${venue.heroUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : { opacity: 0.55 }} />
      <div className="row cap over"><span>{venue.name}</span><span>Muse</span></div>
      <form className="col over" style={{ gap: 18, flexGrow: 1 }} onSubmit={join}>
        <div className="grow" />
        <div className="rule" />
        <h1 className="display in">Your night,<br /><em>in frame.</em></h1>
        <p className="soft in2" style={{ margin: 0 }}>
          {comped
            ? `Photos are on the house tonight, courtesy of ${venue.name}. Get in line and ${who} will come to you.`
            : `${who} is shooting tonight. Choose how you want your photos, get in line, and they land on this phone.`}
        </p>
        {mine ? <a className="btn2" href={'/g/' + mine}>Back to my place in line</a> : <Return />}
        <div className="in3" role="radiogroup" aria-label="Package">
          {options.map((o) => (
            <button type="button" key={o.id} role="radio" aria-checked={pkg === o.id} className={'opt' + (pkg === o.id ? ' on' : '')} onClick={() => setPkg(o.id)}>
              <span><span className="optname">{o.name}</span><br /><span className="note">{o.note}</span></span>
              <span className="num" style={{ fontSize: 30 }}>{o.price ? money(o.price) : 'Free'}</span>
            </button>
          ))}
        </div>
        <div className="field"><label className="cap" htmlFor="name">Name</label><input id="name" autoComplete="given-name" placeholder="First name" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="field"><label className="cap" htmlFor="phone">Phone</label><input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="202 555 0100" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
        <div className="note">Only to text you your private link. Never shared, never used for promos.</div>
        <div className="cap dim">Where will you be?{venue.homeBase ? ` · ${who} shoots ${venue.homeBase}` : ''}</div>
        <div className="chips" role="radiogroup" aria-label="Where you are">
          {[...(table ? [table] : []), ...SPOTS].map((sp) => (
            <button type="button" key={sp} role="radio" aria-checked={spot === sp} className={'chip' + (spot === sp ? ' on' : '')} onClick={() => setSpot(sp)}>{sp}</button>
          ))}
        </div>
        <div className="field"><label className="cap" htmlFor="look">Wearing</label><input id="look" placeholder="optional · red dress" value={look} maxLength={80} onChange={(e) => setLook(e.target.value)} style={{ fontSize: 18 }} /></div>
        <label className="check"><input type="checkbox" checked={age} onChange={(e) => setAge(e.target.checked)} /><span>I am {venue.minAge} or older and agree to be photographed tonight, for my own private gallery. Nothing gets posted without my OK.</span></label>
        {err && <div className="err">{err}</div>}
        <button className="btn" disabled={busy || !age}>{busy ? 'One moment' : paying ? `Pay ${money(venue.prices[pkg])} · get in line` : 'Yes — put me in line'}</button>
        <div className="note" style={{ textAlign: 'center' }}>
          {paying ? 'No photos within 90 minutes means an automatic full refund.' : 'Paid guests go first.'}
          {data.waiting ? ` ${data.waiting} waiting now.` : ''}
        </div>
        <Legal />
        <Powered />
      </form>
    </main>
  );
}

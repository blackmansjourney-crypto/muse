'use client';

import { useEffect, useState } from 'react';
import { QRPanel, WaitingList, PhotoSettings, FindGuest, GuestNotes, ViewToggle } from '@/components/studio';
import { Reveal } from '@/components/reveal';
import { VenueSlides } from '@/components/slides';
import { TipChips, TipBox } from '@/components/tips';

const now = Date.now();
const iso = (min) => new Date(now - min * 60000).toISOString();
const WAITING = [
  { id: 'a', name: 'Maya Brooks', venue: 'Chi-Cha Lounge', consented: false, createdAt: iso(2) },
  { id: 'b', name: 'Will', venue: 'Chi-Cha Lounge', consented: true, createdAt: iso(9) },
  { id: 'c', name: 'The Aunties', venue: 'Chi-Cha Lounge', consented: true, createdAt: iso(26) },
];
const FOUND = [
  { id: 'a', code: 'KM48', name: 'Maya Brooks', venue: 'Chi-Cha Lounge', photos: 6 },
  { id: 'b', code: 'TR27', name: 'Will', venue: 'Chi-Cha Lounge', photos: 0 },
  { id: 'c', code: 'MX93', name: 'Marcus', venue: 'Public Bar Live', photos: 11 },
];
const PHOTOS = ['/demo/publicbar.jpg', '/demo/chicha.jpg', '/demo/awakening.jpg', '/demo/publicbar.jpg', '/demo/awakening.jpg', '/demo/chicha.jpg'];

export default function Screens() {
  const [view, setView] = useState(null);
  useEffect(() => setView(new URLSearchParams(window.location.search).get('s')), []);
  const [picked, setPicked] = useState(new Set([0, 2, 3]));
  const [tog, setTog] = useState('me');
  const [tip, setTip] = useState(500);
  if (view === 'qr') return <QRPanel name="Maya Brooks" source="photographer" consented={false} code="KM48" link="https://muse.atcheofficial.com/g/sample" onUpload={() => {}} onBack={() => {}} onCancel={() => {}} />;
  if (view === 'reveal') return <Reveal photo={{ url: '/demo/publicbar.jpg' }} count={6} venue={{ name: 'Public Bar Live' }} who="Xavier" enter={() => {}} />;
  if (view === 'home') {
    return (
      <main className="screen" style={{ gap: 18 }}>
        <div className="row"><div><div className="cap">Muse · Studio</div><div className="cap dim" style={{ fontSize: 9 }}>Powered by ATCH<span className="gold">É</span></div></div><span className="row" style={{ gap: 16 }}><span className="cap gold">? How</span><span className="cap dim">Sign out</span></span></div>
        <h2 className="display signed" style={{ fontSize: 44 }}>Tonight</h2>
        <div className="kicker">Doors are open, Xavier. Go catch someone.</div>
        <div className="grid2">
          <div><div className="cap dim">Open</div><div className="num">3</div></div>
          <div><div className="cap dim">Delivered</div><div className="num">5</div></div>
          <div><div className="cap dim">Bought</div><div className="num">2<span className="note"> · 40%</span></div></div>
          <div><div className="cap dim">Tonight</div><div className="num gold">$44</div></div>
        </div>
        <WaitingList rows={WAITING} go={() => {}} />
        <button className="btn">New session</button>
        <button className="btn2">Auto-sort a whole roll</button>
        <div className="note" style={{ textAlign: 'center' }}>Sample data</div>
      </main>
    );
  }
  if (view === 'tips') {
    return (
      <main className="screen" style={{ gap: 16 }}>
        <div className="cap dim">Checkout · picking photos</div>
        <div className="row" style={{ borderTop: '1px solid var(--rule)', paddingTop: 14 }}><span className="cap soft">Any three</span><span className="num gold">$18</span></div>
        <div className="note">A third photo is already included in this price.</div>
        <TipChips who="Xavier" tip={tip} setTip={setTip} />
        <button className="btn">Pay ${(18 + tip / 100).toFixed(0)} · Apple Pay or card</button>
        <div className="hair" />
        <div className="cap dim">After they own them, or when the venue covers it</div>
        <TipBox who="Xavier" tips={{ given: 0 }} tip={tip} setTip={setTip} send={() => {}} />
        <div className="note" style={{ textAlign: 'center' }}>Sample data</div>
      </main>
    );
  }
  if (view === 'landing') {
    return (
      <main className="screen">
        <VenueSlides slides={[{ url: '/demo/publicbar.jpg', venue: 'Public Bar Live' }, { url: '/demo/awakening.jpg', venue: 'Focus Social Club' }]} />
        <div className="heroshade" aria-hidden="true" />
        <div className="row cap over"><span>Muse</span><span className="dim">Washington, DC</span></div>
        <div className="grow" />
        <div className="col over">
          <div className="rule" />
          <h1 className="display in">Your night,<br /><em>in frame.</em></h1>
          <p className="soft in2" style={{ margin: 0, maxWidth: 310 }}>The photographer at your venue sends your photos straight to your phone, before you leave. Only you can see them. Nothing gets posted.</p>
          <div className="note in3">Got a code from your photographer or the venue? Point your phone camera at it.</div>
          <span className="link cap dim in3">Photographer? Sign in →</span>
        </div>
      </main>
    );
  }
  if (view === 'find') {
    return (
      <main className="screen" style={{ gap: 18 }}>
        <div className="row"><div><div className="cap">Muse · Studio</div></div><span className="cap dim">Sign out</span></div>
        <h2 className="display signed" style={{ fontSize: 44 }}>Tonight</h2>
        <FindGuest rows={FOUND} go={() => {}} />
        <WaitingList rows={WAITING.slice(0, 2)} go={() => {}} />
        <div className="note" style={{ textAlign: 'center' }}>Sample data · type KM48 or "mar"</div>
      </main>
    );
  }
  if (view === 'guest') {
    return (
      <main className="screen" style={{ gap: 16 }}>
        <div className="row cap"><span>← Studio</span><span className="cap"><span className="blink" />Live</span></div>
        <div><div className="cap dim">Chi-Cha Lounge · No. KM48</div><h2 className="display" style={{ fontSize: 40, marginTop: 6 }}>Maya Brooks</h2></div>
        <ViewToggle value={tog} onChange={setTog} guest="Maya" />
        {tog === 'me' ? <GuestNotes value="Birthday group of 5. Wants candids by the bar. Ask about the venue package." onSave={async () => true} /> : <div className="peekwrap"><iframe className="peek" src="/demo" title="Guest view sample" /><div className="note" style={{ textAlign: 'center' }}>Exactly what they see on their phone, live. Buttons do nothing here.</div></div>}
        <div className="note" style={{ textAlign: 'center' }}>Sample data</div>
      </main>
    );
  }
  if (view === 'photos') {
    return (
      <main className="screen" style={{ gap: 16 }}>
        <div className="row cap"><span>← Studio</span><span className="row" style={{ gap: 14 }}><span className="cap gold">? How</span><span className="cap"><span className="blink" />Live</span></span></div>
        <h2 className="display" style={{ fontSize: 40 }}>Maya</h2>
        <div className="row">
          <span className="cap dim">6 photos</span>
          <span className="row" style={{ gap: 14 }}><span className="cap dim">All</span><span className="cap gold">Settings · {picked.size}</span><span className="cap dim">Done</span></span>
        </div>
        <div className="thumbs">
          {PHOTOS.map((src, i) => (
            <button key={i} className={'thumb' + (picked.has(i) ? ' picked' : '')} onClick={() => { const n = new Set(picked); n.has(i) ? n.delete(i) : n.add(i); setPicked(n); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" />
              <span className="fno">{String(i + 1).padStart(2, '0')}A</span>
              <span className={'tick' + (picked.has(i) ? ' on' : '')} />
              {i === 1 && <span className="cap wmtag">Band</span>}
            </button>
          ))}
        </div>
        <PhotoSettings count={picked.size} current={null} guestDefault="center" pays onApply={() => {}} onClose={() => {}} />
        <div className="note" style={{ textAlign: 'center' }}>Sample data</div>
      </main>
    );
  }
  return (
    <main className="screen" style={{ gap: 14 }}>
      <h2 className="display">Design <em>review.</em></h2>
      {['tips', 'landing', 'qr', 'find', 'guest', 'home', 'photos', 'reveal'].map((s) => <a key={s} className="btn2" href={`/review?s=${s}`}>{s}</a>)}
    </main>
  );
}

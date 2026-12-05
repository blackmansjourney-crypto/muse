'use client';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';

export function Powered({ dark }) {
  return (
    <div className="cap" style={{ color: dark ? '#6b655b' : 'var(--grey)', fontSize: 9.5 }}>
      powered by ATCH<span style={{ color: dark ? '#9a7b2f' : 'var(--gold)' }}>É</span>
    </div>
  );
}

export function QR({ value, label, tight }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let on = true;
    QRCode.toDataURL(value, { margin: 0, width: 720, errorCorrectionLevel: 'M', color: { dark: '#0A0A0A', light: '#F2EEE6' } })
      .then((u) => on && setSrc(u))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [value]);
  return (
    <div className="qr" style={tight ? { padding: 8, width: '100%' } : undefined}>
      {src ? <img src={src} alt={label || 'QR code'} /> : <div style={{ aspectRatio: '1' }} />}
    </div>
  );
}

// Runs a function now and every few seconds while the page is visible.
export function usePoll(fn, ms, on = true, always = false) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!on) return;
    let stop = false;
    let timer;
    const tick = async () => {
      if (stop) return;
      if (always || document.visibilityState === 'visible') {
        try {
          await ref.current();
        } catch {}
      }
      if (!stop) timer = setTimeout(tick, ms);
    };
    tick();
    const wake = () => {
      if (document.visibilityState === 'visible') {
        clearTimeout(timer);
        tick();
      }
    };
    document.addEventListener('visibilitychange', wake);
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [ms, on, always]);
}

export function Thread({ messages, me, names, follow = true }) {
  const end = useRef(null);
  useEffect(() => {
    if (follow) end.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, follow]);
  return (
    <div className="msgs">
      {messages.map((m) => (
        <div key={m.id} className={'msg in' + (m.sender === me ? ' me' : '')}>
          <div className={'cap ' + (m.sender === me ? 'dim' : 'gold')}>{m.sender === me ? 'You' : names[m.sender]}</div>
          <div className="txt">{m.body}</div>
        </div>
      ))}
      <div ref={end} />
    </div>
  );
}

// "Back to my photos" for anyone who closed the tab and scanned or opened MUSE again on the same phone.
export function Return({ className = 'btn2' }) {
  const [token, setToken] = useState('');
  useEffect(() => {
    try {
      const last = JSON.parse(localStorage.getItem('muse:last') || 'null');
      if (last?.token && Date.now() - last.at < 7 * 86400000) setToken(last.token);
    } catch {}
  }, []);
  if (!token) return null;
  return <a className={className} href={'/g/' + token}>Back to my photos</a>;
}

export function Legal({ dark }) {
  const style = { color: dark ? '#4a453d' : 'var(--grey)', textDecoration: 'underline' };
  return (
    <div className="note" style={{ textAlign: 'center', fontSize: 11 }}>
      <a href="/terms" style={style}>Terms</a> · <a href="/privacy" style={style}>Privacy</a> · <a href="/takedown" style={style}>Remove a photo</a>
    </div>
  );
}

// Help for the photographer: a "? How" link that opens the steps for the screen they are on.
const GUIDES = {
  studio: {
    title: ['Running', 'a night.'],
    steps: [
      'Add your venue once under Venues: its name, your prices, and the photo of the space. This makes the venue QR code for the door, the bar and the tables.',
      'Tap New session when someone says yes. Either they scan your code and fill in their own name, or you type it in and hand them the code.',
      'Shoot. Open the session and upload, or use Auto-sort a whole roll: they show the code on their phone, you shoot it, and every photo after it goes to them.',
      'The line tab shows who is waiting, paid guests first. Each guest has a color on their screen so you can find them.',
      'Guests see their photos within minutes and pay on their phone. Tonight shows what you have made.',
    ],
  },
  session: {
    title: ['One', 'guest.'],
    steps: [
      'The code on this screen opens their private page. Let them scan it, or text them the link.',
      'Tap Add photos and pick from your camera roll. Uploads keep trying on a weak signal; leave the page open until they finish.',
      'Their photos appear on their phone within a few minutes, with prices. You will see here when they buy.',
      'Messages: anything they send you shows here. Close the session when you are done with them.',
    ],
  },
  roll: {
    title: ['Sort', 'a roll.'],
    steps: [
      'Before each guest, shoot the code on their phone screen. That frame is the marker.',
      'Every photo after a marker goes to that guest, until the next marker.',
      'Pick the whole roll here. MUSE finds the markers and shows you who gets what before anything is sent.',
      'Check the groups, then send. Photos with no marker before them stay with you.',
    ],
  },
  venue: {
    title: ['Your', 'venue.'],
    steps: [
      'The name and photo are what guests see when they scan the venue code.',
      'Guest pays: guests buy their photos. Venue pays: the venue covers it and guests get them free.',
      'The free list lets guests see their photos first and pay after. Paid guests still go to the front of the line.',
      'Save, then print the venue code from this page for the door, the bar and the tables.',
    ],
  },
};

export function HowTo({ page = 'studio' }) {
  const [open, setOpen] = useState(false);
  const g = GUIDES[page] || GUIDES.studio;
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <>
      <button className="link cap gold" onClick={() => setOpen(true)} aria-label="How this screen works">? How</button>
      {open && (
        <div className="sheet" role="dialog" aria-label="How this works">
          <div className="screen">
            <div className="row"><button className="link cap" onClick={() => setOpen(false)}>← Back</button><span className="cap dim">How it works</span></div>
            <div className="hair" />
            <h2 className="display">{g.title[0]}<br /><em>{g.title[1]}</em></h2>
            <div>
              {g.steps.map((t, i) => (
                <div className="step" key={i}><span className="n">{i + 1}</span><span>{t}</span></div>
              ))}
            </div>
            <div className="note">Stuck? Email xavier@atcheofficial.com.</div>
          </div>
        </div>
      )}
    </>
  );
}

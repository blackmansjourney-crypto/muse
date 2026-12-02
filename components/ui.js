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

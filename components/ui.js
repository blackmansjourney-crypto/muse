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

export function QR({ value, label }) {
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
    <div className="qr">
      {src ? <img src={src} alt={label || 'QR code'} /> : <div style={{ aspectRatio: '1' }} />}
    </div>
  );
}

// Runs a function now and every few seconds while the page is visible.
export function usePoll(fn, ms, on = true) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!on) return;
    let stop = false;
    let timer;
    const tick = async () => {
      if (stop) return;
      if (document.visibilityState === 'visible') {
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
  }, [ms, on]);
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

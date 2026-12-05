'use client';

// Studio pieces that are pure presentation: they take data and callbacks, fetch nothing.
// The studio pages use them, and the preview-only /review page renders them with sample data.

import { useState } from 'react';
import { QR, WatermarkPicker, WATERMARK_STYLES } from '@/components/ui';

const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';
const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} hr ago` : `${Math.round(h / 24)} d ago`;
};

// The code a guest scans. The main button takes the photographer straight to choosing photos for them.
export function QRPanel({ name, source, consented, link, onUpload, onBack, onCancel }) {
  const who = firstName(name);
  return (
    <main className="screen cream qrscreen">
      <div className="row cap">
        <button className="link cap" style={{ color: 'var(--ink)' }} onClick={onBack}>← {consented ? 'Their photos' : 'Studio'}</button>
        <span className="cap" style={{ color: '#6b6355' }}>{consented ? 'They said yes' : 'Waiting for them'}</span>
      </div>
      <div className="grow" />
      <h1 className="display in" style={{ fontSize: 46 }}>
        {source === 'photographer' && who ? <>{who},<br /><em>scan this.</em></> : <>Scan for<br /><em>your photos.</em></>}
      </h1>
      <QR value={link} label="Guest gallery code" />
      <div className="note" style={{ textAlign: 'center', color: '#4a453d' }}>
        {consented ? 'Done. This code opens their gallery any time.' : 'Phone camera on the code. It takes them ten seconds.'}
      </div>
      <div className="grow" />
      <button className="btn ink" onClick={onUpload}>Upload photos for {who || 'this guest'}</button>
      {!consented && <div className="note" style={{ textAlign: 'center', color: '#4a453d', marginTop: -8 }}>No need to wait. Their photos hold until they say yes.</div>}
      {!consented && onCancel && <button className="link cap" style={{ color: '#6b6355', alignSelf: 'center' }} onClick={onCancel}>Cancel this guest</button>}
    </main>
  );
}

// Studio home: who still needs photos, newest first, one tap to upload.
export function WaitingList({ rows, go }) {
  if (!rows.length) return null;
  return (
    <section className="waiting">
      <div className="row"><span className="cap gold">Waiting for photos</span><span className="cap dim">{rows.length}</span></div>
      {rows.map((r) => (
        <button key={r.id} className="wrow" onClick={() => go(r.id)}>
          <span className="wname">{r.name || 'Guest'}<span className="cap dim"> · {r.venue}</span></span>
          <span className="cap dim">{r.consented ? 'Said yes' : 'Has the code'} · {ago(r.createdAt)}</span>
          <span className="cap gold wgo">Upload →</span>
        </button>
      ))}
    </section>
  );
}

// Settings for one photo or a selected group. Anything left as "keep" is not touched.
export function PhotoSettings({ count, current, guestDefault, onApply, onClose, busy, pays = true }) {
  const [look, setLook] = useState(current?.watermark || 'keep');
  const [price, setPrice] = useState('keep');
  const [show, setShow] = useState('keep');
  const label = count === 1 ? 'This photo' : `${count} photos`;
  const choice = (val, set, opts) => (
    <div className="seg">
      {opts.map(([k, t]) => <button key={k} type="button" className={'cap' + (val === k ? ' on' : '')} onClick={() => set(k)}>{t}</button>)}
    </div>
  );
  const changed = look !== (current?.watermark || 'keep') || price !== 'keep' || show !== 'keep';
  return (
    <div className="sheetpanel" role="dialog" aria-label={`Settings for ${label}`}>
      <div className="row"><span className="cap gold">{label}</span><button className="link cap dim" onClick={onClose}>Close</button></div>
      <div className="cap dim">Watermark</div>
      <WatermarkPicker
        value={look}
        onChange={setLook}
        extra={['keep', count === 1 ? 'Guest default' : 'Leave as is', count === 1 ? `Same as the rest (${(WATERMARK_STYLES.find((x) => x[0] === guestDefault) || WATERMARK_STYLES[3])[1]}).` : 'Each keeps its own.', `/watermarks/${guestDefault || 'center'}.jpg`]}
      />
      {pays && (
        <>
          <div className="cap dim">Price</div>
          {choice(price, setPrice, [['keep', 'Leave'], ['free', 'Free'], ['charge', 'Charge']])}
        </>
      )}
      <div className="cap dim">Guest sees it</div>
      {choice(show, setShow, [['keep', 'Leave'], ['show', 'Show'], ['hide', 'Hide']])}
      <button className="btn" disabled={!changed || !!busy} onClick={() => onApply({ watermark: look === 'keep' ? (count === 1 && current?.watermark ? 'session' : undefined) : look, price: price === 'keep' ? undefined : price, show: show === 'keep' ? undefined : show })}>
        {busy || `Apply to ${label.toLowerCase()}`}
      </button>
    </div>
  );
}

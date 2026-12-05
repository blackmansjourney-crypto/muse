'use client';

// Studio pieces that are pure presentation: they take data and callbacks, fetch nothing.
// The studio pages use them, and the preview-only /review page renders them with sample data.

import { useState } from 'react';
import { QR, WatermarkPicker, WATERMARK_STYLES, useWakeLock } from '@/components/ui';
import { findGuests } from '@/lib/rules';

const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';
const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} hr ago` : `${Math.round(h / 24)} d ago`;
};

// The code a guest scans. The main button takes the photographer straight to choosing photos for them.
export function QRPanel({ name, source, consented, link, code, onUpload, onBack, onCancel }) {
  const who = firstName(name);
  useWakeLock(true);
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
      {code && <div className="guestcode" aria-label={`Guest code ${code.split('').join(' ')}`}><span className="cap">Their code</span><span className="num">{code}</span></div>}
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

// Studio home: type a guest's code (or the start of their name) to jump to them.
export function FindGuest({ rows, go }) {
  const [q, setQ] = useState('');
  const hits = q.trim() ? findGuests(rows, q).slice(0, 5) : [];
  const submit = (e) => {
    e.preventDefault();
    if (hits[0]) go(hits[0].id);
  };
  return (
    <form className="find" onSubmit={submit} role="search">
      <div className="field">
        <label className="cap" htmlFor="findguest">Find a guest</label>
        <input id="findguest" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Code, like KM48, or a name" autoCapitalize="characters" autoComplete="off" spellCheck={false} style={{ fontSize: 20, letterSpacing: '.06em' }} />
      </div>
      {q.trim() && !hits.length && <div className="note">Nobody with that code or name in your recent guests.</div>}
      {hits.map((r) => (
        <button key={r.id} type="button" className="wrow" onClick={() => go(r.id)}>
          <span className="wname">{r.name || 'Guest'}<span className="cap dim"> · {r.code}</span></span>
          <span className="cap dim">{r.venue} · {r.photos ? `${r.photos} photo${r.photos === 1 ? '' : 's'}` : 'no photos yet'}</span>
          <span className="cap gold wgo">Open →</span>
        </button>
      ))}
    </form>
  );
}

// Private notes on a guest. Only the studio sees them; the guest page never gets this field.
export function GuestNotes({ value, onSave }) {
  const [text, setText] = useState(value || '');
  const [state, setState] = useState('');
  const save = async () => {
    if (text === (value || '')) return;
    setState('Saving');
    const ok = await onSave(text);
    setState(ok ? 'Saved' : '');
    if (ok) setTimeout(() => setState(''), 1500);
  };
  return (
    <div className="field notes">
      <label className="cap" htmlFor="gnotes">Private notes <span className="dim">· only you see these</span>{state && <span className="gold"> · {state}</span>}</label>
      <textarea id="gnotes" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} onBlur={save} placeholder="Birthday group, wants candids, came back twice, tips well…" />
    </div>
  );
}

// Your view or the guest's view of the same session.
export function ViewToggle({ value, onChange, guest }) {
  return (
    <div className="seg viewseg" role="tablist" aria-label="Whose view">
      {[['me', 'My view'], ['guest', `${guest}'s view`]].map(([k, label]) => (
        <button key={k} role="tab" aria-selected={value === k} className={'cap' + (value === k ? ' on' : '')} onClick={() => onChange(k)}>{label}</button>
      ))}
    </div>
  );
}

// The guest page as the guest sees it, inside the studio. Look only: nothing in it can buy, message or change anything.
export function GuestPreview({ link }) {
  const src = link ? new URL(link).pathname + '?peek=1' : null;
  return (
    <div className="peekwrap">
      {src ? <iframe className="peek" src={src} title="What your guest sees" /> : <div className="note">No guest link yet.</div>}
      <div className="note" style={{ textAlign: 'center' }}>Exactly what they see on their phone, live. Buttons do nothing here.</div>
    </div>
  );
}

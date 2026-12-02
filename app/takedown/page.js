'use client';
import { useState } from 'react';
import { call } from '@/lib/client';
import { Powered, Legal } from '@/components/ui';

export default function Takedown() {
  const [f, setF] = useState({ name: '', contact: '', venue: '', night: '', detail: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await call('/api/takedown', f);
      setDone(true);
    } catch (e2) {
      setErr(e2.message);
    }
    setBusy(false);
  };
  return (
    <main className="screen">
      <div className="row cap"><a href="/" style={{ color: 'inherit' }}>Muse</a><span className="dim">Remove a photo</span></div>
      <div className="hair" />
      {done ? (
        <>
          <div className="grow" />
          <h1 className="display">Request<br /><em>received.</em></h1>
          <p className="soft" style={{ margin: 0 }}>A person will look at this and reply to the contact you gave, usually within 24 hours.</p>
          <div className="grow" />
        </>
      ) : (
        <form className="col" style={{ flexGrow: 1 }} onSubmit={send}>
          <h2 className="display">Take a<br /><em>photo down.</em></h2>
          <p className="soft" style={{ margin: 0 }}>If you are in a MUSE photo and want it gone, tell us. You do not need to have been the guest. If it is your own gallery, the fastest way is Data → Delete inside it.</p>
          <div className="field"><label className="cap" htmlFor="tn">Name</label><input id="tn" value={f.name} onChange={set('name')} placeholder="optional" /></div>
          <div className="field"><label className="cap" htmlFor="tc">Reach me</label><input id="tc" required value={f.contact} onChange={set('contact')} placeholder="phone or email" style={{ fontSize: 18 }} /></div>
          <div className="field"><label className="cap" htmlFor="tv">Venue</label><input id="tv" value={f.venue} onChange={set('venue')} placeholder="where" /></div>
          <div className="field"><label className="cap" htmlFor="td">Night</label><input id="td" value={f.night} onChange={set('night')} placeholder="which night" /></div>
          <label className="cap dim" htmlFor="tx">Which photo, and why</label>
          <textarea id="tx" className="area" required value={f.detail} onChange={set('detail')} maxLength={1500} placeholder="What you were wearing, who you were with, roughly what time" />
          {err && <div className="err">{err}</div>}
          <div className="grow" />
          <button className="btn" disabled={busy}>{busy ? 'Sending' : 'Send request'}</button>
          <Legal />
        </form>
      )}
      <Powered />
    </main>
  );
}

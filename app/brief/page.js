'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { BRIEF_TYPES, briefType } from '@/lib/brief';

// The brief Video Lab sends clients: /brief?t=venue&j=<job>&n=<first name>&e=<event>
export default function Brief() {
  const [ctx, setCtx] = useState(null);
  const [f, setF] = useState({ name: '', handle: '', contact: '', website: '' });
  const [a, setA] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const n = (p.get('n') || '').slice(0, 40);
    setCtx({ type: briefType(p.get('t')), job: (p.get('j') || '').slice(0, 60), first: n, event: (p.get('e') || '').slice(0, 120) });
    if (n) setF((x) => ({ ...x, name: n }));
  }, []);
  if (!ctx) return <main className="screen" />;
  const q = BRIEF_TYPES[ctx.type].questions;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await call('/api/brief', { ...f, type: ctx.type, job: ctx.job, title: ctx.event, answers: a });
      setDone(true);
      window.scrollTo(0, 0);
    } catch (e2) {
      setErr(e2.message);
    }
    setBusy(false);
  };
  const Mark = () => <span>ATCH<span style={{ color: 'var(--gold)' }}>É</span></span>;
  return (
    <main className="screen">
      <div className="row cap"><Mark /><span className="dim">Your brief</span></div>
      <div className="hair" />
      {done ? (
        <>
          <div className="grow" />
          <h1 className="display">Brief<br /><em>received.</em></h1>
          <p className="soft" style={{ margin: 0 }}>Thank you{ctx.first ? ', ' + ctx.first : ''}. Xavier will read it and reach out to set up a quick call.</p>
          <div className="grow" />
        </>
      ) : (
        <form className="col" style={{ flexGrow: 1 }} onSubmit={send}>
          <h2 className="display">Hey{ctx.first ? ' ' + ctx.first : ''}.<br /><em>Tell me what you want.</em></h2>
          <p className="soft" style={{ margin: 0 }}>Fill this out so I know exactly what you want{ctx.event ? ' for ' + ctx.event : ''}. About 3 minutes. Skip anything you don’t know yet.</p>
          <div className="field"><label className="cap" htmlFor="bn">Name</label><input id="bn" required value={f.name} onChange={set('name')} autoComplete="name" /></div>
          <div className="field"><label className="cap" htmlFor="bh">Instagram</label><input id="bh" value={f.handle} onChange={set('handle')} placeholder="@" autoCapitalize="none" /></div>
          <div className="field"><label className="cap" htmlFor="bc">Reach me</label><input id="bc" required value={f.contact} onChange={set('contact')} placeholder="phone or email" style={{ fontSize: 18 }} /></div>
          <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px' }}><input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></div>
          {q.map(([id, label], i) => (
            <div key={id} className="col" style={{ gap: 8, marginTop: 6 }}>
              <label htmlFor={'bq-' + id} style={{ fontSize: 15, lineHeight: 1.4 }}>{i + 1}. {label}</label>
              <textarea id={'bq-' + id} className="area" rows={3} style={{ minHeight: 84 }} maxLength={2000} value={a[id] || ''} onChange={(e) => setA({ ...a, [id]: e.target.value })} />
            </div>
          ))}
          {err && <div className="err" role="alert">{err}</div>}
          <div className="grow" />
          <button className="btn goldbtn" disabled={busy}>{busy ? 'Sending' : 'Send my brief'}</button>
        </form>
      )}
      <div className="cap dim" style={{ fontSize: 9.5 }}>ATCH<span style={{ color: 'var(--gold)' }}>É</span> · film and photography</div>
    </main>
  );
}

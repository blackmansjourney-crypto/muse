'use client';
import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supa, studio, money, first } from '@/lib/client';
import { QR, usePoll, Thread, HowTo } from '@/components/ui';
import { sendPhoto, keyFor, queuePut, queueDrop, queueFor } from '@/lib/uploads';

const FLAG = { soft: 'Soft', dark: 'Dark', bright: 'Blown' };

export default function SessionPage() {
  const { id } = useParams();
  const router = useRouter();
  const api = '/api/studio/sessions/' + id;
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [queue, setQueue] = useState([]);
  const [showQR, setShowQR] = useState(false);
  const [sel, setSel] = useState(null);
  const [text, setText] = useState('');
  const [more, setMore] = useState(false);
  const [copied, setCopied] = useState(false);
  const files = useRef(new Map());
  const links = useRef(new Map());

  const load = async () => {
    try {
      const r = await studio(api);
      for (const p of r.photos) {
        const had = links.current.get(p.id);
        if (had && Date.now() - had.at < 480000) p.url = had.url;
        else if (p.url) links.current.set(p.id, { url: p.url, at: Date.now() });
      }
      setD(r);
    } catch (e) {
      if (e.status === 401) router.push('/studio');
      else if (e.status === 404) setErr('This session no longer exists.');
    }
  };
  usePoll(load, 5000);

  const act = async (body) => {
    setErr('');
    try {
      await studio(api, body);
      await load();
      return true;
    } catch (e) {
      setErr(e.message);
      return false;
    }
  };

  const mark = (key, patch) => setQueue((q) => q.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  // Upload one photo. It retries by itself with a growing pause, and survives a closed tab.
  const tries = useRef(new Map());
  const sendOne = async (key) => {
    const file = files.current.get(key);
    if (!file) return;
    mark(key, { state: 'sending', error: '' });
    try {
      await sendPhoto(id, key, file);
      files.current.delete(key);
      tries.current.delete(key);
      queueDrop(id, key);
      setQueue((q) => q.filter((x) => x.key !== key));
      load();
    } catch (e) {
      const n = (tries.current.get(key) || 0) + 1;
      tries.current.set(key, n);
      if (n < 5 && e.status !== 415 && e.status !== 404) {
        mark(key, { state: 'retrying', error: navigator.onLine ? 'Retrying' : 'No signal · will resume' });
        setTimeout(() => files.current.has(key) && sendOne(key), Math.min(30000, 2000 * 2 ** n));
      } else {
        mark(key, { state: 'failed', error: e.message });
      }
    }
  };
  const drain = async (keys) => {
    const worker = async () => {
      while (keys.length) await sendOne(keys.shift());
    };
    // Two at a time keeps things moving on venue wifi without choking it.
    await Promise.all([worker(), worker()]);
  };

  // Pick up anything left over from before: a dropped connection, a closed tab, a dead battery.
  useEffect(() => {
    let on = true;
    queueFor(id).then((left) => {
      if (!on || !left.length) return;
      const fresh = [];
      for (const x of left) {
        if (files.current.has(x.key)) continue;
        files.current.set(x.key, x.file);
        fresh.push({ key: x.key, name: x.name, state: 'waiting' });
      }
      setQueue((q) => [...q, ...fresh]);
      drain(fresh.map((x) => x.key));
    });
    const back = () => {
      for (const key of files.current.keys()) {
        tries.current.set(key, 0);
        sendOne(key);
      }
    };
    window.addEventListener('online', back);
    return () => {
      on = false;
      window.removeEventListener('online', back);
    };
  }, [id]);

  const pick = async (e) => {
    const list = [...(e.target.files || [])];
    e.target.value = '';
    const fresh = [];
    for (const file of list) {
      const key = keyFor(file);
      if (files.current.has(key)) continue;
      files.current.set(key, file);
      queuePut(id, key, file);
      fresh.push({ key, name: file.name, state: 'waiting' });
    }
    setQueue((q) => [...q, ...fresh]);
    await drain(fresh.map((x) => x.key));
  };

  const retouch = async (photoId, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErr('');
    try {
      const u = await studio('/api/studio/upload-url', { kind: 'photo', sessionId: id, clientKey: `retouch:${photoId}:${Date.now()}`, ext: /png$/i.test(file.type) ? 'png' : 'jpg' });
      const up = await supa().storage.from('muse').uploadToSignedUrl(u.path, u.token, file, { contentType: file.type || 'image/jpeg' });
      if (up.error) throw new Error('Upload dropped. Try again.');
      await studio(api, { action: 'retouch_upload', photoId, path: u.path });
      links.current.delete(photoId);
      load();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  if (!d) return <main className="screen">{err ? <><div className="err">{err}</div><button className="btn2" onClick={() => router.push('/studio')}>Back to studio</button></> : <><div className="grow" /><div className="skel" style={{ height: 120 }} /></>}</main>;

  const s = d.session;
  const guest = first(s.name) || 'Guest';
  const paidTotal = d.purchases.filter((p) => p.status === 'paid').reduce((a, p) => a + p.amount, 0);
  const paid = d.purchases.some((p) => p.status === 'paid');
  const ios = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);
  const note = `${s.name ? first(s.name) + ', your' : 'Your'} photos from ${d.venue.name} are ready. Private link, up for 7 days: ${s.link}`;
  const sms = s.phone ? `sms:${s.phone}${ios ? '&' : '?'}body=${encodeURIComponent(note)}` : null;
  const selected = d.photos.find((p) => p.id === sel);
  const needsQR = !s.consented || showQR;

  if (needsQR) {
    return (
      <main className="screen cream">
        <div className="row cap"><button className="link cap" style={{ color: 'var(--ink)' }} onClick={() => (s.consented ? setShowQR(false) : router.push('/studio'))}>← {s.consented ? 'Session' : 'Studio'}</button><span>No. {s.code}</span></div>
        <div className="grow" />
        <h1 className="display in" style={{ fontSize: 48 }}>{s.source === 'photographer' && s.name ? <>{guest},<br /><em>scan this.</em></> : <>Scan<br /><em>for your photos.</em></>}</h1>
        <QR value={s.link} label="Guest gallery code" />
        <div className="note" style={{ textAlign: 'center', color: '#4a453d' }}>{s.consented ? 'They have said yes. This opens their gallery.' : 'This screen moves on by itself once they say yes.'}</div>
        <div className="grow" />
        {!s.consented && <button className="btn" onClick={() => act({ action: 'delete' }).then((ok) => ok && router.push('/studio'))}>Cancel this session</button>}
      </main>
    );
  }

  return (
    <main className="screen" style={{ gap: 16 }}>
      <div className="row">
        <button className="link cap" onClick={() => router.push('/studio')}>← Studio</button>
        <span className="row" style={{ gap: 14 }}><HowTo page="session" /><span className="cap">{s.status === 'live' ? <><span className="blink" />Live</> : s.status}</span></span>
      </div>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div><div className="cap dim">{d.venue.name} · No. {s.code}</div><h2 className="display" style={{ fontSize: 40, marginTop: 6 }}>{s.name || 'Guest'}</h2></div>
        <div style={{ textAlign: 'right' }}>
          <div className="cap dim">{paid ? 'Paid' : d.venue.mode === 'guest_pays' ? 'Not yet' : 'Comped'}</div>
          <div className={'num' + (paid ? ' gold' : ' dim')} style={{ fontSize: 30 }}>{paid ? (paidTotal ? money(paidTotal) : 'Gift') : '—'}</div>
        </div>
      </div>
      {s.line === 'queued' && <button className="btn goldbtn" onClick={() => act({ action: 'call_up' })}>Call them up · &ldquo;You&rsquo;re up&rdquo;</button>}
      {s.line === 'up' && <button className="btn2" onClick={() => act({ action: 'line_done' })}>They are with me · clear from line</button>}

      <label className="btn" style={{ cursor: 'pointer' }}>
        Add photos
        <input type="file" accept="image/jpeg,image/png" multiple hidden onChange={pick} />
      </label>
      {queue.length > 0 && (
        <div className="list">
          {queue.map((q) => (
            <div key={q.key} className="item" style={{ padding: '10px 0' }}>
              <span className="note" style={{ overflowWrap: 'anywhere' }}>{q.name}{q.error ? ' · ' + q.error : ''}</span>
              {q.state === 'failed' ? <button className="chip warn" onClick={() => { tries.current.set(q.key, 0); sendOne(q.key); }}>Retry</button> : <span className="cap dim">{q.state === 'sending' ? 'Sending' : q.state === 'retrying' ? 'Waiting' : 'Queued'}</span>}
            </div>
          ))}
        </div>
      )}
      {err && <div className="err">{err}</div>}

      {d.photos.length ? (
        <div className="thumbs">
          {d.photos.map((p) => (
            <button key={p.id} className={'thumb' + (p.hidden ? ' off' : '')} onClick={() => setSel(p.id === sel ? null : p.id)} style={p.id === sel ? { outline: '1px solid var(--gold)', outlineOffset: -1 } : undefined}>
              {p.url && <img src={p.url} alt={`Photo ${p.n}`} loading="lazy" />}
              {(p.top || p.hidden || p.owned || p.similar || p.retouch === 'requested' || p.flags.length > 0) && (
                <span className={'cap flag' + (p.top || p.owned ? ' gold' : '')}>
                  {p.hidden ? 'Hidden' : p.retouch === 'requested' ? 'Retouch due' : p.owned && d.venue.mode === 'guest_pays' ? 'Sold' : p.top ? 'Top pick' : p.similar ? 'Similar' : FLAG[p.flags[0]]}
                </span>
              )}
            </button>
          ))}
        </div>
      ) : (
        <div className="note">No photos yet. They land on {guest}&rsquo;s phone within seconds of upload, so shoot, add, and keep moving.</div>
      )}
      {selected && (
        <div className="chips">
          <span className="chip" style={{ border: 0, paddingLeft: 0 }}>No. {selected.n}{selected.similar ? ' · looks like another frame' : ''}{selected.flags.length ? ' · ' + selected.flags.map((f) => FLAG[f]).join(', ') : ''}</span>
          <button className="chip" onClick={() => act({ action: 'hide', photoId: selected.id, hidden: !selected.hidden })}>{selected.hidden ? 'Show to guest' : 'Hide from guest'}</button>
          {selected.retouch === 'requested' && <label className="chip on" style={{ cursor: 'pointer' }}>Upload retouch<input type="file" accept="image/jpeg,image/png" hidden onChange={(e) => retouch(selected.id, e)} /></label>}
          {!selected.owned && <button className="chip warn" onClick={() => act({ action: 'delete_photo', photoId: selected.id }).then(() => setSel(null))}>Delete</button>}
        </div>
      )}

      <div className="hair" />
      <div className="chips">
        {sms && <a className="chip on" href={sms}>Text {guest} the link</a>}
        <button className="chip" onClick={() => navigator.clipboard?.writeText(s.link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>{copied ? 'Copied' : 'Copy link'}</button>
        <button className="chip" onClick={() => setShowQR(true)}>Show code</button>
        <button className="chip" onClick={() => setMore(!more)}>{more ? 'Less' : 'More'}</button>
      </div>
      {more && (
        <div className="chips">
          {!paid && d.venue.mode === 'guest_pays' && <button className="chip" onClick={() => window.confirm(`Gift every photo to ${guest} for free?`) && act({ action: 'gift' })}>Gift all photos</button>}
          {s.status === 'live' && <button className="chip" onClick={() => act({ action: 'close' })}>Close session</button>}
          {(s.status === 'closed' || s.status === 'revoked') && <button className="chip" onClick={() => act({ action: 'reopen' })}>Reopen</button>}
          {s.status !== 'revoked' && <button className="chip warn" onClick={() => window.confirm('Switch off this gallery link? The guest will no longer be able to open it.') && act({ action: 'revoke' })}>Revoke access</button>}
          <button className="chip warn" onClick={() => window.confirm('Delete this session and every photo in it for good?') && act({ action: 'delete' }).then((ok) => ok && router.push('/studio'))}>Delete session</button>
        </div>
      )}
      <div className="note">{s.phone || 'No phone'}{s.email ? ' · ' + s.email : ''}{s.freeClaimed ? ' · took the free Story photo' : ''}{s.spot ? ' · at: ' + s.spot : ''}{s.look ? ' · ' + s.look : ''}</div>

      <div className="hair" />
      <div className="cap dim">Messages</div>
      {d.messages.length ? <Thread follow={false} messages={d.messages} me="photographer" names={{ guest, assistant: 'Concierge · AI', photographer: 'You' }} /> : <div className="note">Nothing yet. Guests can ask for another shot or a question from their gallery.</div>}
      <form className="field" onSubmit={(e) => { e.preventDefault(); const t = text.trim(); if (t) act({ action: 'message', body: t }).then((ok) => ok && setText('')); }}>
        <input aria-label="Reply" placeholder={`Reply to ${guest}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} style={{ fontSize: 20 }} />
        <button className="link cap gold" style={{ paddingBottom: 6 }}>Send</button>
      </form>
    </main>
  );
}

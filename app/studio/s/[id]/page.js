'use client';
import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supa, studio, money, first } from '@/lib/client';
import { QR, usePoll, Thread, HowTo, WatermarkPicker, WATERMARK_STYLES, useWakeLock } from '@/components/ui';
import { QRPanel, PhotoSettings, GuestNotes, ViewToggle, GuestPreview } from '@/components/studio';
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
  const [skipQR, setSkipQR] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('upload'));
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  const [settingsFor, setSettingsFor] = useState(null);
  const [setBusy, setSetBusy] = useState('');
  const fileRef = useRef(null);
  const [pricing, setPricing] = useState(null);
  const [wm, setWm] = useState(null);
  const [wmBusy, setWmBusy] = useState('');
  const [sel, setSel] = useState(null);
  const [text, setText] = useState('');
  const [more, setMore] = useState(false);
  const [copied, setCopied] = useState(false);
  const [view, setView] = useState('me');
  // Keep the phone awake while photos are still uploading, so a dim screen does not stall them.
  useWakeLock(queue.length > 0);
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
  const tipTotal = d.purchases.filter((p) => p.status === 'paid').reduce((a, p) => a + (p.tip || 0), 0);
  const paid = d.purchases.some((p) => p.status === 'paid');
  const ios = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);
  const note = `${s.name ? first(s.name) + ', your' : 'Your'} photos from ${d.venue.name} are ready. Private link, up for 7 days: ${s.link}`;
  const sms = s.phone ? `sms:${s.phone}${ios ? '&' : '?'}body=${encodeURIComponent(note)}` : null;
  const selected = d.photos.find((p) => p.id === sel);
  const needsQR = (!s.consented && !skipQR) || showQR;

  const fileInput = <input ref={fileRef} type="file" accept="image/jpeg,image/png" multiple hidden onChange={pick} />;
  if (needsQR) {
    return (
      <>
        {fileInput}
        <QRPanel
          name={s.name}
          source={s.source}
          consented={s.consented}
          link={s.link}
          code={s.code}
          onBack={() => (s.consented ? setShowQR(false) : router.push('/studio'))}
          onUpload={() => { fileRef.current?.click(); setShowQR(false); setSkipQR(true); }}
          onCancel={() => window.confirm('Cancel this guest? Their code stops working.') && act({ action: 'delete' }).then((ok) => ok && router.push('/studio'))}
        />
      </>
    );
  }

  return (
    <>
    {fileInput}
    <main className="screen" style={{ gap: 16 }}>
      <div className="row">
        <button className="link cap" onClick={() => router.push('/studio')}>← Studio</button>
        <span className="row" style={{ gap: 14 }}><HowTo page="session" /><span className="cap">{s.status === 'live' ? <><span className="blink" />Live</> : s.status}</span></span>
      </div>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div><div className="cap dim">{d.venue.name} · No. {s.code}</div><h2 className="display" style={{ fontSize: 40, marginTop: 6 }}>{s.name || 'Guest'}</h2></div>
        <div style={{ textAlign: 'right' }}>
          <div className="cap dim">{paid ? 'Paid' : d.venue.mode === 'guest_pays' ? 'Not yet' : 'Comped'}</div>
          <div className={'num' + (paid ? ' gold' : ' dim')} style={{ fontSize: 30 }}>{paid ? (paidTotal ? money(paidTotal) : tipTotal ? '' : 'Gift') : '—'}</div>
          {tipTotal > 0 && <div className="cap gold">+ {money(tipTotal)} tip</div>}
          {s.igOk && <div className="cap gold">{s.igOk === 'all' ? 'IG OK · all photos' : 'IG OK · free photo'}</div>}
        </div>
      </div>
      <ViewToggle value={view} onChange={setView} guest={guest} />
      {view === 'guest' ? <GuestPreview link={s.link} /> : <>
      <GuestNotes key={s.id} value={s.notes} onSave={(notes) => act({ action: 'notes', notes })} />
      {!s.consented && (
        <button className="banner" onClick={() => setShowQR(true)}>
          <span className="cap gold">Waiting for them to say yes</span>
          <span className="note">Upload away. Photos appear on their phone once they scan and agree. Tap to show their code.</span>
        </button>
      )}
      <button className="pricebar" onClick={() => setPricing(pricing ? null : { mode: d.venue.custom ? d.venue.mode : 'venue', one: d.venue.prices.one / 100, three: d.venue.prices.three / 100, all: d.venue.prices.all / 100 })}>
        <span className="cap dim">This guest pays</span>
        <span className="cap">{d.venue.mode !== 'guest_pays' ? 'Nothing · on the house' : `${money(d.venue.prices.one)} · ${money(d.venue.prices.three)} · ${money(d.venue.prices.all)}`}{d.venue.custom ? ' · custom' : ''}</span>
        <span className="cap gold">{pricing ? 'Close' : 'Change'}</span>
      </button>
      {pricing && (
        <div className="pricepanel">
          <div className="seg">
            {[['venue', 'Venue price'], ['guest_pays', 'Custom'], ['venue_comps', 'Free']].map(([k, label]) => (
              <button key={k} className={'cap' + (pricing.mode === k ? ' on' : '')} onClick={() => setPricing({ ...pricing, mode: k })}>{label}</button>
            ))}
          </div>
          {pricing.mode === 'guest_pays' && (
            <div className="grid3">
              {[['one', 'One'], ['three', 'Any three'], ['all', 'Whole night']].map(([k, label]) => (
                <div className="field" key={k}>
                  <label className="cap" htmlFor={'p' + k}>{label}</label>
                  <input id={'p' + k} type="number" inputMode="decimal" min="0" step="1" value={pricing[k]} onChange={(e) => setPricing({ ...pricing, [k]: e.target.value })} />
                </div>
              ))}
            </div>
          )}
          <div className="note">{pricing.mode === 'venue' ? `Back to ${d.venue.name}'s prices.` : pricing.mode === 'venue_comps' ? 'Every photo of this guest is free. Nothing to pay.' : 'Only this guest. Dollars. The venue stays as it is.'}</div>
          <button className="btn2" onClick={() => act({ action: 'pricing', mode: pricing.mode, price_one: Math.round(pricing.one * 100), price_three: Math.round(pricing.three * 100), price_all: Math.round(pricing.all * 100) }).then((ok) => ok && setPricing(null))}>Save for this guest</button>
        </div>
      )}
      <button className="pricebar" onClick={() => setWm(wm ? null : (d.venue.watermark === d.venue.venueWatermark ? 'venue' : d.venue.watermark))}>
        <span className="cap dim">Watermark</span>
        <span className="cap">{(WATERMARK_STYLES.find((x) => x[0] === d.venue.watermark) || WATERMARK_STYLES[0])[1]}{d.venue.watermark !== d.venue.venueWatermark ? ' · this guest only' : ''}</span>
        <span className="cap gold">{wm ? 'Close' : 'Change'}</span>
      </button>
      {wm && (
        <div className="pricepanel">
          <WatermarkPicker value={wm} onChange={setWm} extra={['venue', 'Venue default', `Use ${d.venue.name}'s setting.`, `/watermarks/${d.venue.venueWatermark}.jpg`]} />
          <div className="note">Changes the previews {guest} already has too. Paid photos are never marked.</div>
          <button className="btn2" disabled={!!wmBusy} onClick={async () => { setWmBusy('Redoing previews'); const ok = await act({ action: 'watermark', style: wm }); links.current.clear(); setWmBusy(''); if (ok) { setWm(null); load(); } }}>{wmBusy || 'Save for this guest'}</button>
        </div>
      )}
      {s.line === 'queued' && <button className="btn goldbtn" onClick={() => act({ action: 'call_up' })}>Call them up · &ldquo;You&rsquo;re up&rdquo;</button>}
      {s.line === 'up' && <button className="btn2" onClick={() => act({ action: 'line_done' })}>They are with me · clear from line</button>}

      <button className="btn" onClick={() => fileRef.current?.click()}>Add photos for {guest}</button>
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

      {d.photos.length > 0 && (
        <div className="row">
          <span className="cap dim">{d.photos.length} photo{d.photos.length === 1 ? '' : 's'}</span>
          {picking ? (
            <span className="row" style={{ gap: 14 }}>
              <button className="link cap dim" onClick={() => setPicked(new Set(picked.size === d.photos.length ? [] : d.photos.map((p) => p.id)))}>{picked.size === d.photos.length ? 'None' : 'All'}</button>
              <button className="link cap gold" disabled={!picked.size} onClick={() => setSettingsFor([...picked])}>Settings · {picked.size}</button>
              <button className="link cap dim" onClick={() => { setPicking(false); setPicked(new Set()); }}>Done</button>
            </span>
          ) : (
            <button className="link cap gold" onClick={() => { setPicking(true); setSel(null); }}>Select</button>
          )}
        </div>
      )}
      {d.photos.length ? (
        <div className="thumbs">
          {d.photos.map((p) => (
            <button key={p.id} className={'thumb' + (p.hidden ? ' off' : '') + (picking && picked.has(p.id) ? ' picked' : '')} aria-pressed={picking ? picked.has(p.id) : undefined} onClick={() => { if (picking) { const n = new Set(picked); n.has(p.id) ? n.delete(p.id) : n.add(p.id); setPicked(n); } else setSel(p.id === sel ? null : p.id); }} style={!picking && p.id === sel ? { outline: '1px solid var(--gold)', outlineOffset: -1 } : undefined}>
              {p.url && <img src={p.url} alt={`Photo ${p.n}`} loading="lazy" />}
              <span className="fno">{String(p.n).padStart(2, '0')}A</span>
              {picking && <span className={'tick' + (picked.has(p.id) ? ' on' : '')} aria-hidden="true" />}
              {p.watermark && <span className="cap wmtag">{(WATERMARK_STYLES.find((x) => x[0] === p.watermark) || ['', ''])[1]}</span>}
              {(p.top || p.hidden || p.owned || p.comp || p.similar || p.retouch === 'requested' || p.flags.length > 0) && (
                <span className={'cap flag' + (p.top || p.owned ? ' gold' : '')}>
                  {p.hidden ? 'Hidden' : p.retouch === 'requested' ? 'Retouch due' : p.comp ? 'Free' : p.owned && d.venue.mode === 'guest_pays' ? 'Sold' : p.top ? 'Top pick' : p.similar ? 'Similar' : FLAG[p.flags[0]]}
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
          <button className="chip on" onClick={() => setSettingsFor([selected.id])}>Settings</button>
          <button className="chip" onClick={() => act({ action: 'hide', photoId: selected.id, hidden: !selected.hidden })}>{selected.hidden ? 'Show to guest' : 'Hide from guest'}</button>
          {selected.retouch === 'requested' && <label className="chip on" style={{ cursor: 'pointer' }}>Upload retouch<input type="file" accept="image/jpeg,image/png" hidden onChange={(e) => retouch(selected.id, e)} /></label>}
          {d.venue.mode === 'guest_pays' && (selected.comp || !selected.owned) && <button className={'chip' + (selected.comp ? ' on' : '')} onClick={() => act({ action: 'comp', photoId: selected.id, comp: !selected.comp })}>{selected.comp ? 'Free · tap to charge' : 'Make this one free'}</button>}
          {!selected.owned && <button className="chip warn" onClick={() => act({ action: 'delete_photo', photoId: selected.id }).then(() => setSel(null))}>Delete</button>}
        </div>
      )}

      {settingsFor && (
        <PhotoSettings
          count={settingsFor.length}
          current={settingsFor.length === 1 ? d.photos.find((p) => p.id === settingsFor[0]) : null}
          guestDefault={d.venue.watermark}
          pays={d.venue.mode === 'guest_pays'}
          busy={setBusy}
          onClose={() => setSettingsFor(null)}
          onApply={async (c) => {
            setSetBusy(c.watermark ? 'Redoing previews' : 'Saving');
            const ok = await act({ action: 'photos', ids: settingsFor, ...c });
            links.current.clear();
            setSetBusy('');
            if (ok) { setSettingsFor(null); setPicking(false); setPicked(new Set()); load(); }
          }}
        />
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
      </>}
    </main>
    </>
  );
}

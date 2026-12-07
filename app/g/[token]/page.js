'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { stampSvg } from '@/lib/stamp';
import { useParams } from 'next/navigation';
import { call, money, first } from '@/lib/client';
import { Powered, usePoll, Thread, QR, Legal, useWakeLock } from '@/components/ui';
import { SPOTS } from '@/lib/beacon';
import { Reveal } from '@/components/reveal';
import { TipChips, TipBox } from '@/components/tips';
import { offerFor } from '@/lib/rules';

const KEEP_MS = 8 * 60 * 1000;
// ?peek=1 is the photographer looking at this page from the studio: same page, nothing saved, no buttons work.
const isPeek = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('peek');

export default function GuestPage() {
  const { token } = useParams();
  const api = `/api/g/${token}`;
  const [data, setData] = useState(null);
  const [view, setView] = useState('main');
  const [picked, setPicked] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [justPaid, setJustPaid] = useState(false);
  const [tip, setTip] = useState(0);
  const [revealed, setRevealed] = useState(true);
  useEffect(() => { try { setRevealed(!!localStorage.getItem('muse:seen:' + token)); } catch {} }, [token]);
  const links = useRef(new Map());
  const checked = useRef(false);
  const [peek, setPeek] = useState(false);
  useEffect(() => setPeek(isPeek()), []);

  const load = async () => {
    let d;
    try {
      d = await call(checked.current ? api : api + '?check=1');
      checked.current = true;
    } catch (e) {
      if (e.status === 404) setData({ state: 'gone' });
      return;
    }
    // Keep the same image address for a while so pictures do not reload every few seconds.
    for (const p of d.photos || []) {
      const key = p.id + (p.owned ? ':o' : ':p');
      const had = links.current.get(key);
      if (had && Date.now() - had.at < KEEP_MS) {
        p.url = had.url;
        p.file = had.file;
      } else if (p.url) {
        links.current.set(key, { url: p.url, file: p.file, at: Date.now() });
      }
    }
    if (d.state === 'ok' && d.session.consented && !isPeek()) {
      try {
        localStorage.setItem('muse:last', JSON.stringify({ token, at: Date.now() }));
      } catch {}
    }
    setData(d);
  };

  // A nudge when something changes: a chime, a buzz where the phone allows it, and the tab title.
  const seen = useRef(null);
  const audio = useRef(null);
  useEffect(() => {
    const unlock = () => {
      try {
        audio.current = audio.current || new (window.AudioContext || window.webkitAudioContext)();
        audio.current.resume?.();
      } catch {}
    };
    const back = () => {
      if (document.visibilityState === 'visible') document.title = 'MUSE';
    };
    window.addEventListener('pointerdown', unlock);
    document.addEventListener('visibilitychange', back);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      document.removeEventListener('visibilitychange', back);
    };
  }, []);
  useEffect(() => {
    if (data?.state !== 'ok') return;
    const cur = { line: data.session.line, n: data.photos.length };
    const prev = seen.current;
    seen.current = cur;
    if (!prev) return;
    const msg = cur.line === 'up' && prev.line !== 'up' ? 'You\u2019re up' : cur.n > prev.n ? (prev.n ? 'New photos' : 'Your photos are here') : '';
    if (!msg) return;
    try {
      navigator.vibrate?.([220, 120, 220]);
    } catch {}
    try {
      const ctx = audio.current;
      if (ctx && ctx.state === 'running') {
        [0, 0.22].forEach((at, i) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.frequency.value = i ? 1175 : 880;
          g.gain.setValueAtTime(0.0001, ctx.currentTime + at);
          g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + at + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.2);
          o.connect(g).connect(ctx.destination);
          o.start(ctx.currentTime + at);
          o.stop(ctx.currentTime + at + 0.22);
        });
      }
    } catch {}
    if (document.visibilityState !== 'visible') document.title = '\u25CF ' + msg + ' \u00B7 MUSE';
  }, [data]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const paid = q.get('paid');
    if (!paid) return;
    window.history.replaceState(null, '', window.location.pathname);
    call(api, { action: 'confirm', checkoutId: paid })
      .then((r) => {
        if (r.ok) setJustPaid(true);
        setPicked([]);
        load();
      })
      .catch(() => {});
  }, []);

  usePoll(load, 5000, data?.state !== 'gone' && data?.state !== 'deleted', true);

  const act = async (body, after) => {
    if (isPeek()) {
      setErr('Guest view. Your guest can tap this; here it does nothing.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const r = await call(api, body);
      if (r.url) {
        window.location.href = r.url;
        return;
      }
      await load();
      after?.(r);
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  if (!data) {
    return (
      <main className="screen">
        <div className="row cap"><span>Muse</span></div>
        <div className="grow" />
        <div className="skel" style={{ height: 120 }} />
      </main>
    );
  }
  if (data.state !== 'ok') return <Closed state={data.state} venue={data.venue?.name} />;

  const { session, venue, photographer, photos } = data;
  const who = first(photographer.name) || 'your photographer';
  const names = { photographer: photographer.name, assistant: 'Concierge · AI', guest: 'You' };

  const lockedNow = photos.filter((p) => !p.owned).length;
  const now = !session.consented
    ? 'Say yes to get your photos'
    : !photos.length
      ? session.line === 'up'
        ? `Find ${who} now · hold your screen up`
        : session.line === 'queued' && session.place
          ? session.place === 1 ? 'You are next · stay close' : `In line · ${session.place - 1} ahead of you`
          : 'Photos on the way · keep this page open'
      : !lockedNow
        ? 'All yours · tap a photo to save it'
        : data.credits > 0
          ? `Pick ${data.credits} more · included in your package`
          : lockedNow === 1
            ? 'Your photo is ready · unlock it below'
            : lockedNow <= 3
              ? 'Your photos are ready · unlock them below'
              : 'Pick your photos · or take the whole night';
  const wrap = (node) => (
    <>
      {peek && <div className="peekbar cap">Guest view · what {session.name ? first(session.name) : 'they'} see{session.name ? 's' : ''} · buttons are off</div>}
      <Shell now={now} who={who} canAsk={session.consented} ask={() => setView('chat')}>{node}</Shell>
    </>
  );

  if (!session.consented) return wrap(<Consent session={session} venue={venue} who={who} busy={busy} err={err} act={act} texts={data.texts} />);

  if (view === 'chat') {
    return wrap(
      <Chat
        back={() => setView('main')}
        messages={data.messages}
        names={names}
        who={who}
        concierge={data.concierge}
        send={(text, done) => act({ action: 'message', body: text }, done)}
        busy={busy}
        err={err}
      />
    );
  }
  if (view === 'data') return wrap(<Data back={() => setView('main')} busy={busy} err={err} wipe={() => act({ action: 'delete' }, () => setData({ state: 'deleted' }))} />);

  if (!photos.length) {
    if (session.line === 'up') return wrap(<YourTurn session={session} venue={venue} who={who} />);
    return wrap(<Waiting session={session} venue={venue} who={who} ask={() => setView('chat')} act={act} busy={busy} err={err} />);
  }

  const locked = photos.filter((p) => !p.owned);
  if (!revealed && !justPaid && locked.length === photos.length && !data.credits) {
    const lead = photos.find((p) => p.top) || photos[0];
    const enter = () => { try { if (!isPeek()) localStorage.setItem('muse:seen:' + token, '1'); } catch {} setRevealed(true); };
    return wrap(<Reveal photo={lead} count={photos.length} venue={venue} who={who} enter={enter} />);
  }
  const chosen = picked.filter((id) => locked.some((p) => p.id === id));
  const toggle = (id) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const open = photos.find((p) => p.id === openId);
  const allMine = !locked.length;
  const n = chosen.length;
  const pr = venue.prices;
  const L = locked.length;
  const o = offerFor({ picked: n, locked: L, prices: pr });
  const later = 'New photos from tonight still show up here.';
  const offer = {
    ...o,
    ids: o.auto ? locked.map((p) => p.id) : chosen,
    label: o.pkg === 'all'
      ? 'The whole night'
      : o.auto
        ? L === 1 ? 'This photo' : L === 2 ? 'Both photos' : 'All three photos'
        : o.pkg === 'one' ? 'One photo' : n === 3 ? 'Your three photos' : `Your ${n} photos · room for one more`,
    hint: o.pkg === 'all'
      ? n > 3 ? `More than three picks, so you get every photo for ${money(pr.all)}, including ones that arrive later.` : L > 3 ? 'Every photo of you tonight, including the ones still coming. Or pick the ones you want.' : 'Every photo of you tonight, including the ones still coming.'
      : o.auto
        ? L === 2 ? 'Full quality, yours to keep. One more photo is included if another one comes in.' : 'Full quality, yours to keep.'
        : o.pkg === 'one'
          ? L >= 3 ? `Or pick up to three for ${money(pr.three)}.` : L === 2 ? `Or get both for ${money(pr.three)}.` : later
          : n === 2 && L > 2 ? 'Pick one more, it is included in this price.' : n === 2 ? 'One more photo is included if another one comes in.' : L > 3 ? `Every photo from tonight is ${money(pr.all)}. Unpick all to choose that.` : later,
  };
  const total = offer.price + tip;

  return wrap(
    <main className="screen" style={{ gap: 16 }}>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div>
          <div className="cap dim">{venue.name} · No. {session.code}</div>
          <h2 className="display" style={{ fontSize: 44, marginTop: 6 }}>{allMine ? <em>All yours.</em> : 'Tonight'}</h2>
        </div>
        <div style={{ display: 'flex', gap: 18, paddingBottom: 6 }}>
          <button className="link cap gold" onClick={() => setView('chat')}><span className="blink" style={{ width: 5, height: 5 }} />Ask</button>
          <button className="link cap dim" onClick={() => setView('data')}>Data</button>
        </div>
      </div>
      <div className="hair" />
      <Countdown until={session.expiresAt} />
      {justPaid && <div className="cap gold in">Paid. Your photos are unlocked.</div>}
      {session.refunded && <div className="note">Your pre-payment was refunded.</div>}
      {data.comped && <div className="cap gold">On the house · courtesy of {venue.name}</div>}

      <div className="strip">
        {photos.map((p) => {
          const on = chosen.includes(p.id);
          return (
            <div className="card in" key={p.id}>
              <button className="frame" onClick={() => setOpenId(p.id)} aria-label={`Open photo ${p.n}`}>
                {p.url ? <img src={p.url} alt={`Photo ${p.n}`} loading="lazy" /> : <div className="skel" style={{ position: 'absolute', inset: 0 }} />}
                <span className="cap tag">{p.n} / {photos.length}</span>
                {p.top && <span className="cap tag2">Top pick</span>}
              </button>
              {p.owned ? (
                <a className="pick on" href={p.file ? `${p.file}&download=muse-${session.code}-${p.n}.jpg` : '#'}><span>Save full quality</span><span>↓</span></a>
              ) : locked.length === 1 ? null : (
                <button className={'pick' + (on ? ' on' : '')} onClick={() => toggle(p.id)} aria-pressed={on}><span>{on ? 'Picked' : 'Pick this one'}</span><span>{on ? '✓' : '+'}</span></button>
              )}
            </div>
          );
        })}
      </div>

      <div className="grow" />
      {session.consented && <IgSwitch on={session.igOk === 'all'} free={!!session.freePhotoId} busy={busy} set={(on) => act({ action: 'instagram', on })} />}
      {session.freeUrl && <a className="btn2" href={`${session.freeUrl}&download=muse-story.jpg`}>Save my free Story photo ↓</a>}
      {err && <div className="err">{err}</div>}

      {!allMine && data.split ? (
        <SplitPanel split={data.split} busy={busy} cancel={() => act({ action: 'split_cancel' })} />
      ) : allMine ? (
        <div className="col">
          <div className="note">Tap any photo to save it at full quality. New photos from tonight will appear here too.</div>
          <TipBox who={who} tips={data.tips} tip={tip} setTip={setTip} busy={busy} send={() => act({ action: 'tip', tip })} />
          <Powered />
        </div>
      ) : data.credits > 0 ? (
        <div className="col">
          <div className="row" style={{ borderTop: '1px solid var(--rule)', paddingTop: 14 }}>
            <span className="cap soft">Your package · {data.credits} to pick</span>
            <span className="num gold">{n}/{data.credits}</span>
          </div>
          <button className="btn" disabled={busy || !n || n > data.credits} onClick={() => act({ action: 'redeem', photoIds: chosen }, () => setPicked([]))}>
            {n > data.credits ? `Pick ${data.credits} at most` : n ? `Unlock ${n === 1 ? 'this one' : 'these ' + n}` : 'Pick your photos'}
          </button>
        </div>
      ) : (
        <div className="col">
          <div className="row" style={{ borderTop: '1px solid var(--rule)', paddingTop: 14 }}>
            <span className="cap soft">{offer.label}{tip > 0 && <><br /><span className="gold">+ {money(tip)} tip for {who}</span></>}</span>
            <span className="num gold">{money(total)}</span>
          </div>
          <div className="note">{offer.hint}</div>
          <TipChips who={who} presets={data.tips?.presets} tip={tip} setTip={setTip} />
          <button className="btn" disabled={busy} onClick={() => act({ action: 'checkout', photoIds: offer.ids, package: offer.pkg === 'all' ? 'all' : undefined, tip })}>
            {busy ? 'Opening checkout' : `Pay ${money(total)} · Apple Pay or card`}
          </button>
          <SplitStart price={offer.price} busy={busy} start={(ways) => act({ action: 'split', photoIds: offer.ids, package: offer.pkg === 'all' ? 'all' : undefined, ways })} />
        </div>
      )}

      {open && (
        <div className="viewer" role="dialog" aria-label={`Photo ${open.n}`}>
          <img src={open.url} alt={`Photo ${open.n}`} />
          <div className="top row cap">
            <button className="link cap" onClick={() => setOpenId(null)}>← Back</button>
            <span>{open.owned ? 'Yours' : 'Preview'}</span>
          </div>
          <div className="bottom">
            <div className="col">
              <div className="row"><span className="num">No. {open.n}</span><span className="cap soft">{open.owned ? 'Full quality' : 'Clean and full quality once unlocked'}</span></div>
              {open.owned ? (
                <>
                  <a className="btn" href={open.file ? `${open.file}&download=muse-${session.code}-${open.n}.jpg` : '#'}>Save full quality ↓</a>
                  <Story photo={open} venue={venue} code={session.code} night={session.night} />
                  {venue.priceRetouch > 0 && !open.retouch && <button className="btn2" disabled={busy} onClick={() => act({ action: 'retouch', photoId: open.id })}>Retouched edit · {money(venue.priceRetouch)}</button>}
                  {open.retouch === 'requested' && <div className="note">Retouch paid. The new version will replace this photo here.</div>}
                  {open.retouch === 'done' && <div className="cap gold">Retouched edit</div>}
                </>
              ) : (
                <button className="btn" onClick={() => { toggle(open.id); setOpenId(null); }}>{chosen.includes(open.id) ? 'Remove from my picks' : 'Pick this one'}</button>
              )}
              {!open.owned && venue.freeStory && !session.freePhotoId && (
                <button className="btn2" disabled={busy} onClick={() => act({ action: 'free', photoId: open.id }, () => setOpenId(null))}>{busy ? 'Preparing' : 'Take this one free · Story size'}</button>
              )}
              {!open.owned && venue.freeStory && !session.freePhotoId && (
                <div className="note" style={{ textAlign: 'center' }}>Free, and you're OK with us posting it on Instagram.</div>
              )}
              <button className="btn2" onClick={() => { setOpenId(null); setView('chat'); }}>Ask {who} about this one</button>
            </div>
          </div>
        </div>
      )}
      {photographer.workUrl && (
        <a className="worklink" href={photographer.workUrl} target="_blank" rel="noopener noreferrer">
          <span><span className="cap dim">Shot by</span><br /><span className="name">See more of {who}&rsquo;s work</span></span>
          <span className="cap gold">↗</span>
        </a>
      )}
    </main>
  );
}

// The strip at the top always says the one thing to do next, with help a tap away.
function SplitStart({ price, busy, start }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button className="link cap soft" style={{ alignSelf: 'center', padding: 6 }} onClick={() => setOpen(true)}>Split it with friends</button>;
  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="cap soft">Split {money(price)} with</div>
      <div className="tipchips" role="radiogroup" aria-label="Split ways">
        {[2, 3, 4].map((n) => (
          <button key={n} type="button" className="chip" disabled={busy} onClick={() => start(n)}>{n} of us · {money(Math.floor(price / n))}</button>
        ))}
      </div>
      <div className="note">Everyone gets a pay link. The photos unlock for all of you once every share is paid. If the group doesn&rsquo;t finish within a day, everyone gets their money back.</div>
    </div>
  );
}

function SplitPanel({ split, busy, cancel }) {
  const [sent, setSent] = useState({});
  const paid = split.shares.filter((x) => x.paid).length;
  const send = async (x) => {
    const text = `Your share of our photos tonight: ${money(x.amount)} `;
    try {
      if (navigator.share) await navigator.share({ title: 'MUSE photos', text, url: x.link });
      else await navigator.clipboard.writeText(text + x.link);
      setSent((m) => ({ ...m, [x.n]: true }));
    } catch {}
  };
  const mine = split.shares[0];
  return (
    <div className="col">
      <div className="row" style={{ borderTop: '1px solid var(--rule)', paddingTop: 14 }}>
        <span className="cap soft">Split {split.ways} ways<br /><span className="dim">{paid} of {split.ways} paid</span></span>
        <span className="num gold">{money(split.total)}</span>
      </div>
      {split.shares.map((x) => (
        <div className="row" key={x.n} style={{ borderTop: '1px solid var(--rule)', paddingTop: 10 }}>
          <span className="cap">{x.n === 1 ? 'You' : `Friend ${x.n - 1}`} · {money(x.amount)}</span>
          {x.paid ? <span className="cap gold">Paid ✓</span> : x.n === 1 ? <a className="link cap gold" href={x.link}>Pay mine →</a> : <button className="link cap gold" onClick={() => send(x)}>{sent[x.n] ? 'Sent · send again' : 'Send link'}</button>}
        </div>
      ))}
      <div className="note">The photos unlock here once every share is paid. If the group doesn&rsquo;t finish within a day, everyone who paid gets their money back.</div>
      {!paid && <button className="link cap dim" style={{ alignSelf: 'center', padding: 6 }} disabled={busy} onClick={cancel}>Cancel the split</button>}
    </div>
  );
}

function IgSwitch({ on, free, busy, set }) {
  return (
    <label className="check">
      <input type="checkbox" checked={on} disabled={busy} onChange={(e) => set(e.target.checked)} />
      <span>OK to post my photos on Instagram{free && !on ? ' (your free Story photo is already OK)' : ''}. You can turn this off anytime.</span>
    </label>
  );
}

function Shell({ now, who, canAsk, ask, children }) {
  const [help, setHelp] = useState(false);
  const [sent, setSent] = useState('');
  const keep = async () => {
    const url = window.location.origin + window.location.pathname;
    const text = 'My MUSE photos: ' + url;
    let phone = '';
    try {
      phone = (localStorage.getItem('muse:phone') || '').replace(/[^\d+]/g, '');
    } catch {}
    if (phone) {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      window.location.href = `sms:${phone}${ios ? '&' : '?'}body=${encodeURIComponent(text)}`;
      return;
    }
    try {
      if (navigator.share) {
        await navigator.share({ title: 'My MUSE photos', url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setSent('Link copied. Paste it somewhere you will find it.');
    } catch {}
  };
  return (
    <>
      <div className="nowbar" role="status" aria-live="polite">
        <span className="cap what"><span className="blink" style={{ width: 5, height: 5 }} />{now}</span>
        <button className="link cap gold" onClick={() => setHelp(true)} aria-label="Help">? Help</button>
      </div>
      {children}
      {help && (
        <div className="sheet" role="dialog" aria-label="How this works">
          <div className="screen">
            <div className="row"><button className="link cap" onClick={() => setHelp(false)}>← Back</button><span className="cap dim">Help</span></div>
            <div className="hair" />
            <h2 className="display">How this<br /><em>works.</em></h2>
            <div>
              <div className="step"><span className="n">1</span><span>Say yes. Your photos are private to this page.</span></div>
              <div className="step"><span className="n">2</span><span>Get your photo taken. If you are in line, this screen changes color when it is your turn. Hold it up so {who} can find you.</span></div>
              <div className="step"><span className="n">3</span><span>Your photos land here within minutes. Pick the ones you want, pay, save. They stay up for 7 days.</span></div>
            </div>
            <div className="cap gold">Right now · {now}</div>
            <div className="grow" />
            {sent && <div className="note">{sent}</div>}
            <button className="btn" onClick={keep}>Text myself this link</button>
            <div className="note">Closed this page by accident? Open that text, or scan any MUSE code on this phone.</div>
            {canAsk && <button className="btn2" onClick={() => { setHelp(false); ask(); }}>Ask {who} a question</button>}
          </div>
        </div>
      )}
    </>
  );
}

function Consent({ session, venue, who, busy, err, act, texts }) {
  const [name, setName] = useState(session.name || '');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState(false);
  return (
    <main className="screen" style={{ justifyContent: 'flex-end' }}>
      <div className="hero" aria-hidden="true" style={venue.heroUrl ? { backgroundImage: `url(${venue.heroUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined} />
      <div className="heroshade" aria-hidden="true" />
      <div className="row cap" style={{ position: 'absolute', top: 52, left: 28, right: 28 }}><span>{venue.name}</span><span>Muse</span></div>
      <form className="col over" style={{ gap: 20 }} onSubmit={(e) => { e.preventDefault(); try { if (phone) localStorage.setItem('muse:phone', phone); } catch {} act({ action: 'consent', agree: true, age, name, phone }); }}>
        <div className="rule" />
        <h1 className="display in">Your night,<br /><em>in frame.</em></h1>
        <p className="soft in2" style={{ margin: 0, maxWidth: 310 }}>
          {who} is shooting for {venue.name}. Say yes and your photos arrive on this page in minutes. Only you can see them. Nothing gets posted without your OK.
        </p>
        <div className="col in3">
          <div className="field"><label className="cap" htmlFor="name">Name</label><input id="name" autoComplete="given-name" placeholder="First name" value={name} onChange={(e) => setName(e.target.value)} /></div>
          {!session.hasPhone && (
            <div className="field"><label className="cap" htmlFor="phone">Phone</label><input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="202 555 0100" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          )}
          <label className="check"><input type="checkbox" checked={age} onChange={(e) => setAge(e.target.checked)} /><span>I am {venue.minAge} or older and agree to be photographed tonight, for my own private gallery.</span></label>
          {err && <div className="err">{err}</div>}
          <button className="btn" disabled={busy || !age}>Yes — photograph me</button>
          <div className="note" style={{ textAlign: 'center' }}>Your number is only for your link · never shared · delete anytime{texts ? ' · you will get a text when your photos land, reply STOP to end' : ''}</div>
          <Legal />
          <Powered />
        </div>
      </form>
    </main>
  );
}

function Waiting({ session, venue, who, ask, act, busy, err }) {
  const queued = session.line === 'queued';
  useWakeLock(queued);
  return (
    <main className="screen">
      <div className="row cap"><span><span className="blink" />Live</span><span>No. {session.code}</span></div>
      <div className="grow" />
      {queued && session.place ? (
        <>
          <div className="ringwrap"><div className="ring" /><span className="num" style={{ fontSize: 64 }}>{session.place}</span></div>
          <h1 className="display in" style={{ fontSize: 46 }}>{session.place === 1 ? <>You are<br /><em>next.</em></> : <>You are<br /><em>in line.</em></>}</h1>
          <p className="soft in2" style={{ margin: 0 }}>Keep this page open. It turns <span style={{ color: session.beacon.bg }}>{session.beacon.name.toLowerCase()}</span> the moment {who} is ready for you{venue.homeBase ? `, ${venue.homeBase}` : ''}. Paid guests go first.</p>
          <FindMe session={session} who={who} act={act} busy={busy} err={err} />
        </>
      ) : (
        <>
          <h1 className="display in" style={{ fontSize: 52 }}>Your photos<br /><em>are coming.</em></h1>
          <p className="soft in2" style={{ margin: 0 }}>Go back to your night. We&rsquo;ll buzz you the second they land.</p>
        </>
      )}
      <div className="hair" />
      {!queued && <div className="grid3">{[0, 1, 2].map((i) => <div key={i} className="skel" />)}</div>}
      {session.refunded && <div className="note">No photos reached you in time, so your payment was refunded in full.</div>}
      <Slate who={who} />
      <div className="grow" />
      <button className="btn2" onClick={ask}>Ask {who} something</button>
      <div className="row"><span className="cap dim">{venue.name}</span><Powered /></div>
    </main>
  );
}

// The guest's own code. The photographer shoots it first, and every photo after it files to this guest.
function Slate({ who, bare }) {
  const [link, setLink] = useState('');
  useEffect(() => setLink(window.location.origin + window.location.pathname), []);
  if (!link) return null;
  return (
    <div style={{ display: 'flex', gap: 14, alignItems: 'center', textAlign: 'left' }}>
      <div style={{ width: bare ? 132 : 96, flexShrink: 0 }}><QR value={link} label="Your code" tight /></div>
      {!bare && <div className="note">Your code. {who} shoots this first, so every photo after it lands with you.</div>}
    </div>
  );
}

// Story export, made on the phone: the photo on a 9:16 canvas with the venue name and a quiet MUSE mark.
// Time left before the gallery closes. Calm for days, gold and ticking in the last 24 hours.
function Countdown({ until }) {
  const [now, setNow] = useState(() => Date.now());
  const left = until ? new Date(until).getTime() - now : 0;
  const urgent = left > 0 && left < 86400000;
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), urgent ? 1000 : 60000);
    return () => clearInterval(t);
  }, [urgent]);
  if (!until || left <= 0) return null;
  const two = (n) => String(n).padStart(2, '0');
  const d = Math.floor(left / 86400000);
  const h = Math.floor((left % 86400000) / 3600000);
  const m = Math.floor((left % 3600000) / 60000);
  const sec = Math.floor((left % 60000) / 1000);
  return (
    <div className="row countdown" role="timer" aria-label="Time until this gallery closes">
      <span className={'cap ' + (urgent ? 'gold' : 'dim')}>{urgent ? 'Last day · gone in' : 'Gone in'}</span>
      <span className={'num ' + (urgent ? 'gold' : '')}>{urgent ? `${two(h)}:${two(m)}:${two(sec)}` : `${d}d ${two(h)}h ${two(m)}m`}</span>
    </div>
  );
}

function Story({ photo, venue, code, night }) {
  const [state, setState] = useState('idle');
  const [file, setFile] = useState(null);
  const make = async () => {
    setState('making');
    try {
      const img = await new Promise((res, rej) => {
        const i = new Image();
        i.crossOrigin = 'anonymous';
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = photo.url + '&story=1';
      });
      const W = 1080, H = 1920;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const x = c.getContext('2d');
      x.fillStyle = '#0D0B08';
      x.fillRect(0, 0, W, H);
      const t = document.createElement('canvas');
      t.width = 27;
      t.height = 48;
      const cover = Math.max(27 / img.width, 48 / img.height);
      t.getContext('2d').drawImage(img, (27 - img.width * cover) / 2, (48 - img.height * cover) / 2, img.width * cover, img.height * cover);
      x.globalAlpha = 0.5;
      x.drawImage(t, 0, 0, W, H);
      x.globalAlpha = 1;
      x.fillStyle = 'rgba(10,10,10,.4)';
      x.fillRect(0, 0, W, H);
      const bw = 936, bh = 1400;
      const s = Math.min(bw / img.width, bh / img.height);
      x.drawImage(img, (W - img.width * s) / 2, 190 + (bh - img.height * s) / 2, img.width * s, img.height * s);
      const css = getComputedStyle(document.documentElement);
      const display = css.getPropertyValue('--f-display').trim() || 'serif';
      const sans = css.getPropertyValue('--f-sans').trim() || 'sans-serif';
      const stamp = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(stampSvg(W, H, { venue: venue.name, date: night || '' }));
      });
      x.drawImage(stamp, 0, 0, W, H);
      x.font = `500 22px ${sans}, sans-serif`;
      if ('letterSpacing' in x) x.letterSpacing = '6px';
      x.fillStyle = '#B5AFA4';
      x.textAlign = 'right';
      x.fillText('MUSE  ·  POWERED BY ATCHÉ', W - 60, 150);
      const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92));
      setFile(new File([blob], `muse-story-${code}-${photo.n}.jpg`, { type: 'image/jpeg' }));
      setState('ready');
    } catch {
      setState('failed');
    }
  };
  const share = async () => {
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
  };
  if (state === 'ready') return <button className="btn2" onClick={share}>Share to my Story ↑</button>;
  return (
    <>
      <button className="btn2" disabled={state === 'making'} onClick={make}>{state === 'making' ? 'Making your Story' : 'Make a Story version'}</button>
      {state === 'failed' && <div className="err">Could not build that one. Save the photo and post it directly.</div>}
    </>
  );
}

function FindMe({ session, who, act, busy, err }) {
  const [look, setLook] = useState(session.look || '');
  const selfie = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const c = document.createElement('canvas');
      c.width = c.height = 480;
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 480, 480);
      URL.revokeObjectURL(img.src);
      act({ action: 'selfie', image: c.toDataURL('image/jpeg', 0.8) });
    };
    img.src = URL.createObjectURL(file);
  };
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="cap dim">Help {who} find you</div>
      <div className="chips" role="radiogroup" aria-label="Where you are">
        {[...new Set([...(session.spot && !SPOTS.includes(session.spot) ? [session.spot] : []), ...SPOTS])].map((sp) => (
          <button key={sp} role="radio" aria-checked={session.spot === sp} className={'chip' + (session.spot === sp ? ' on' : '')} disabled={busy} onClick={() => act({ action: 'spot', spot: sp, look })}>{sp}</button>
        ))}
      </div>
      <form className="field" onSubmit={(e) => { e.preventDefault(); act({ action: 'spot', spot: session.spot, look }); }}>
        <input aria-label="What you are wearing" placeholder="Wearing… red dress, birthday sash" value={look} maxLength={80} onChange={(e) => setLook(e.target.value)} onBlur={() => look !== (session.look || '') && act({ action: 'spot', spot: session.spot, look })} style={{ fontSize: 18 }} />
      </form>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        {session.selfieUrl && <img src={session.selfieUrl} alt="Your selfie" style={{ width: 56, height: 56, objectFit: 'cover' }} />}
        <label className="btn2" style={{ cursor: 'pointer' }}>
          {busy ? 'One moment' : session.selfieUrl ? 'Retake selfie' : 'Add a quick selfie'}
          <input type="file" accept="image/*" capture="user" hidden onChange={selfie} />
        </label>
      </div>
      <div className="note">Only {who} sees it, only to spot you tonight. Deleted with your gallery.</div>
      {err && <div className="err">{err}</div>}
    </div>
  );
}

function YourTurn({ session, venue, who }) {
  useWakeLock(true);
  const b = session.beacon;
  return (
    <main className="screen" style={{ background: b.bg, color: b.fg, maxWidth: 'none', alignItems: 'center', textAlign: 'center' }}>
      <div className="cap" style={{ alignSelf: 'stretch', display: 'flex', justifyContent: 'space-between' }}><span>Muse</span><span>Now</span></div>
      <div className="grow" />
      <div className="cap">Hold this up</div>
      <div className="display" style={{ fontSize: 'min(46vw, 220px)', lineHeight: 0.9 }}>{session.code}</div>
      <h1 className="display in" style={{ fontSize: 56 }}>You&rsquo;re <em>up.</em></h1>
      <p className="in2" style={{ margin: 0, maxWidth: 300 }}>Find {who}{venue.homeBase ? ` ${venue.homeBase}` : ''} and hold your screen up high.</p>
      <Slate who={who} bare />
      <div className="grow" />
      <div className="cap" style={{ fontSize: 9.5, opacity: 0.7 }}>powered by ATCHÉ</div>
    </main>
  );
}

function Chat({ back, messages, names, who, concierge, send, busy, err }) {
  const [text, setText] = useState('');
  const go = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    send(t, () => setText(''));
  };
  return (
    <main className="screen" style={{ height: '100dvh', gap: 16 }}>
      <div className="row">
        <button className="link cap" onClick={back}>← Back</button>
        <span className="cap gold"><span className="blink" style={{ width: 5, height: 5 }} />{who} · in the room</span>
      </div>
      <div className="hair" />
      {!messages.length && (
        <div className="note">
          Ask for another shot, a different angle, or anything about your photos.
          {concierge ? ` Quick questions get an instant answer from the MUSE concierge, an AI assistant. ${who} sees everything and replies when off the floor.` : ''}
        </div>
      )}
      <Thread messages={messages} me="guest" names={names} />
      {err && <div className="err">{err}</div>}
      <form className="field" onSubmit={go}>
        <input aria-label="Message" placeholder={`Write to ${who}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} style={{ fontSize: 20 }} />
        <button className="link cap gold" style={{ paddingBottom: 6 }} disabled={busy}>{busy ? '···' : 'Send'}</button>
      </form>
    </main>
  );
}

function Data({ back, wipe, busy, err }) {
  const [sure, setSure] = useState(false);
  return (
    <main className="screen">
      <div className="row"><button className="link cap" onClick={back}>← Back</button><span className="cap dim">Your data</span></div>
      <div className="hair" />
      <h2 className="display in">Yours to<br /><em>keep or erase.</em></h2>
      <p className="soft" style={{ margin: 0 }}>
        MUSE holds your first name, phone number and the photos taken of you tonight. They are used only to deliver this gallery. Nothing is sold, shared or used for face recognition. Everything is deleted automatically after 7 days.
      </p>
      <div className="grow" />
      {err && <div className="err">{err}</div>}
      {sure ? (
        <>
          <div className="note">This removes every photo and your details for good, including photos you have paid for. Save those first.</div>
          <button className="btn" disabled={busy} onClick={wipe}>{busy ? 'Deleting' : 'Yes, delete everything'}</button>
          <button className="btn2" onClick={() => setSure(false)}>Keep my gallery</button>
        </>
      ) : (
        <button className="btn2" onClick={() => setSure(true)}>Delete my photos and data</button>
      )}
    </main>
  );
}

function Closed({ state, venue }) {
  const copy = {
    gone: ['Nothing', 'here.', 'This link is not active. Scan the code again or ask your photographer for a new one.'],
    deleted: ['All', 'erased.', 'Your photos and details have been deleted.'],
    revoked: ['Gallery', 'closed.', 'Access to this gallery was switched off. Ask your photographer if you think that is a mistake.'],
    expired: ['Gallery', 'closed.', `Galleries stay up for 7 days. This one${venue ? ' from ' + venue : ''} has ended and its photos were deleted.`],
  }[state] || ['Nothing', 'here.', ''];
  return (
    <main className="screen">
      <div className="row cap"><span>Muse</span></div>
      <div className="grow" />
      <div className="rule" />
      <h1 className="display in">{copy[0]}<br /><em>{copy[1]}</em></h1>
      <p className="soft" style={{ margin: 0 }}>{copy[2]}</p>
      <div className="grow" />
      <Powered />
    </main>
  );
}

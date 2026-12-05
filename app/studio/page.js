'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supa, studio, money } from '@/lib/client';
import { Powered, QR, usePoll, HowTo, WatermarkPicker } from '@/components/ui';
import { WaitingList, FindGuest } from '@/components/studio';

export default function Studio() {
  const [auth, setAuth] = useState('loading'); // loading | out | in | denied
  const [missing, setMissing] = useState(false);
  const [why, setWhy] = useState('');

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      setMissing(true);
      return;
    }
    supa().auth.getSession().then(({ data }) => setAuth(data.session ? 'in' : 'out'));
    const { data: sub } = supa().auth.onAuthStateChange((_e, session) => setAuth(session ? 'in' : 'out'));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (missing) {
    return (
      <main className="screen">
        <div className="grow" />
        <h2 className="display">Almost<br /><em>there.</em></h2>
        <p className="soft">The Supabase keys are not set in Vercel yet. Add them under Settings → Environment Variables, then redeploy.</p>
        <div className="grow" />
      </main>
    );
  }
  if (auth === 'loading') return <main className="screen"><div className="grow" /><div className="skel" style={{ height: 120 }} /></main>;
  if (auth === 'out') return <SignIn />;
  return <Dash denied={(msg) => { setWhy(msg || ''); setAuth('denied'); }} isDenied={auth === 'denied'} why={why} />;
}

function SignIn() {
  const [email, setEmail] = useState(() => { try { return localStorage.getItem('muse:email') || ''; } catch { return ''; } });
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    let error = null;
    try {
      const r = await fetch('/api/auth/link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: email.trim() }) });
      const j = await r.json().catch(() => ({}));
      if (j.error) error = { message: j.error };
      else if (!j.sent) ({ error } = await supa().auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: window.location.origin + '/studio' } }));
    } catch (e) {
      error = { message: 'Could not reach the server. Try again.' };
    }
    setBusy(false);
    if (error) setErr(error.message);
    else { try { localStorage.setItem('muse:email', email.trim()); } catch {} setSent(true); }
  };
  return (
    <main className="screen">
      <div className="hero" aria-hidden="true" style={{ opacity: 0.5 }} />
      <div className="row cap over"><span>Muse</span><span className="dim">Studio</span></div>
      <div className="grow" />
      <form className="col over" onSubmit={go}>
        <div className="rule" />
        <h1 className="display in">{sent ? <>Check<br /><em>your email.</em></> : <>Open<br /><em>the studio.</em></>}</h1>
        {sent ? (
          <p className="soft">A sign-in link is on its way to {email}. Open it on this phone.</p>
        ) : (
          <>
            <div className="field"><label className="cap" htmlFor="email">Email</label><input id="email" type="email" autoComplete="email" required placeholder="you@studio.com" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            {err && <div className="err">{err}</div>}
            <button className="btn" disabled={busy}>{busy ? 'Sending' : 'Email me a sign-in link'}</button>
          </>
        )}
        <Powered />
      </form>
    </main>
  );
}

function Dash({ denied, isDenied, why }) {
  const router = useRouter();
  const [d, setD] = useState(null);
  const [tab, setTab] = useState('sessions');
  const [addVenue, setAddVenue] = useState(false);
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState('');

  const load = async () => {
    try {
      setD(await studio('/api/studio/overview'));
      setErr('');
    } catch (e) {
      if (e.status === 403) denied(e.message);
      else if (e.status === 401) supa().auth.signOut();
      else setErr(e.message);
    }
  };
  usePoll(load, 8000, !isDenied);

  if (isDenied) {
    return (
      <main className="screen">
        <div className="grow" />
        <h2 className="display">Almost<br /><em>in.</em></h2>
        <p className="soft">{why || 'You’re on the list. We’ll email you the minute your studio is switched on.'}</p>
        <button className="btn2" onClick={() => supa().auth.signOut()}>Sign out</button>
        <div className="grow" />
      </main>
    );
  }
  if (!d) return <main className="screen"><div className="grow" />{err ? <div className="err">{err}</div> : <div className="skel" style={{ height: 120 }} />}</main>;
  if (creating) return <NewSession venues={d.venues} back={() => setCreating(false)} done={(id) => router.push('/studio/s/' + id)} />;

  const s = d.stats;
  const rate = s.opted ? Math.round((s.bought / s.opted) * 100) : 0;
  const open = d.sessions.filter((x) => x.status === 'pending' || x.status === 'live');
  const closed = d.sessions.filter((x) => x.status === 'closed' || x.status === 'revoked');

  return (
    <main className="screen" style={{ gap: 18 }}>
      <div className="row">
        <div><div className="cap">Muse · Studio</div><Powered /></div>
        <span className="row" style={{ gap: 16 }}><HowTo page="studio" /><button className="link cap dim" onClick={() => supa().auth.signOut()}>Sign out</button></span>
      </div>
      <h2 className="display signed" style={{ fontSize: 44 }}>{greet().head}</h2>
      <div className="kicker">{greet().line(d.me.name)}</div>
      <div className="grid2">
        <div><div className="cap dim">Open</div><div className="num">{s.open}</div></div>
        <div><div className="cap dim">Delivered</div><div className="num">{s.delivered}</div></div>
        <div><div className="cap dim">Bought</div><div className="num">{s.bought}<span className="note"> · {rate}%</span></div></div>
        <div><div className="cap dim">Tonight</div><div className="num gold">{money(s.revenue)}</div></div>
      </div>
      {(!d.ready.payments || !d.venues.length) && (
        <div className="note">
          {!d.venues.length ? 'Sessions belong to a venue, so add one first. It takes a minute. ' : ''}
          {!d.ready.payments ? 'Payments are off until the Stripe key is added in Vercel.' : ''}
        </div>
      )}
      {d.sessions.length > 0 && <FindGuest rows={d.sessions} go={(id) => router.push('/studio/s/' + id)} />}
      <WaitingList
        rows={d.sessions.filter((r) => r.tonight && !r.photos && r.status !== 'closed' && r.status !== 'revoked').sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))}
        go={(id) => router.push('/studio/s/' + id + '?upload=1')}
      />
      {d.venues.length ? (
        <button className="btn" onClick={() => setCreating(true)}>New session</button>
      ) : (
        <button className="btn" onClick={() => { setAddVenue(true); setTab('venues'); }}>Add your first venue</button>
      )}
      <button className="btn2" onClick={() => router.push('/studio/roll')}>Auto-sort a whole roll</button>
      <div className="tabs">
        {['sessions', 'line', 'venues', 'more'].map((t) => (
          <button key={t} className={'tab cap' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>{t === 'line' ? 'The line' : t}</button>
        ))}
      </div>
      {err && <div className="err">{err}</div>}
      {tab === 'sessions' && (
        <>
          <SessionList rows={open} empty="No open sessions. Tap New session when someone says yes." go={(id) => router.push('/studio/s/' + id)} />
          {closed.length > 0 && <><div className="cap dim" style={{ marginTop: 10 }}>Closed</div><SessionList rows={closed} go={(id) => router.push('/studio/s/' + id)} /></>}
        </>
      )}
      {tab === 'line' && <Line venues={d.venues} go={(id) => router.push('/studio/s/' + id)} />}
      {tab === 'venues' && <Venues d={d} reload={load} startNew={addVenue} onStarted={() => setAddVenue(false)} />}
      {tab === 'more' && <More d={d} go={(path) => router.push(path)} />}
    </main>
  );
}

// A line that changes with the hour, so the studio feels like it knows what night it is.
function greet() {
  const h = new Date().getHours();
  const first = (n) => String(n || '').split(' ')[0];
  if (h >= 18 || h < 1) return { head: 'Tonight', line: (n) => `Doors are open${n ? ', ' + first(n) : ''}. Go catch someone.` };
  if (h >= 1 && h < 5) return { head: 'Late', line: (n) => 'Last call is when the best frames happen.' };
  if (h >= 5 && h < 12) return { head: 'Morning', line: (n) => 'Last night is still selling. Check who bought.' };
  return { head: 'Today', line: (n) => `Set the venue, charge the batteries${n ? ', ' + first(n) : ''}.` };
}

function SessionList({ rows, empty, go }) {
  if (!rows.length) return empty ? <div className="note">{empty}</div> : null;
  return (
    <div className="list">
      {rows.map((r) => (
        <button key={r.id} className="item" onClick={() => go(r.id)}>
          <span>
            <span className="name">{r.name || 'Guest'} <span className="dim" style={{ fontSize: 15 }}>{r.code}</span></span><br />
            <span className="cap dim">{r.venue} · {!r.consented ? 'waiting for yes' : r.photos ? `${r.photos} photo${r.photos === 1 ? '' : 's'}` : r.line === 'queued' ? 'in line' : 'no photos yet'}</span>
          </span>
          <span className="cap" style={{ textAlign: 'right' }}>
            {r.waiting && <span className="gold"><span className="blink" style={{ width: 5, height: 5 }} />Msg<br /></span>}
            {r.paid ? <span className="gold">{r.amount ? money(r.amount) : 'Gift'}</span> : <span className="dim">→</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

function NewSession({ venues, back, done }) {
  const [venueId, setVenueId] = useState(() => {
    try {
      const last = localStorage.getItem('muse:venue');
      return venues.some((v) => v.id === last) ? last : venues[0]?.id;
    } catch {
      return venues[0]?.id;
    }
  });
  const [mode, setMode] = useState(null);
  const [f, setF] = useState({ name: '', phone: '', email: '' });
  const [price, setPrice] = useState('venue');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const make = async (m) => {
    setBusy(true);
    setErr('');
    try {
      localStorage.setItem('muse:venue', venueId);
    } catch {}
    try {
      const r = await studio('/api/studio/sessions', { venueId, mode: m, ...f, ...(price === 'free' ? { pricing: 'venue_comps' } : {}) });
      done(r.id);
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  };
  return (
    <main className="screen">
      <div className="row"><button className="link cap" onClick={mode ? () => setMode(null) : back}>← Back</button><span className="cap dim">New session</span></div>
      <div className="hair" />
      <h2 className="display in">{mode ? <>Their<br /><em>details.</em></> : <>Who is<br /><em>next?</em></>}</h2>
      <div className="field">
        <label className="cap" htmlFor="venue">Venue</label>
        <select id="venue" value={venueId} onChange={(e) => setVenueId(e.target.value)}>{venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
      </div>
      <div className="field">
        <span className="cap">This guest</span>
        <div className="seg" style={{ marginTop: 8 }}>
          {[['venue', 'Pays venue price'], ['free', 'On the house']].map(([k, label]) => (
            <button type="button" key={k} className={'cap' + (price === k ? ' on' : '')} onClick={() => setPrice(k)}>{label}</button>
          ))}
        </div>
      </div>
      {err && <div className="err">{err}</div>}
      {!mode ? (
        <>
          <div className="grow" />
          <button className="btn" disabled={busy} onClick={() => make('guest')}>They scan · they fill it in</button>
          <div className="note">Shows a code. They scan it, add their own name and number, and say yes.</div>
          <button className="btn2" disabled={busy} onClick={() => setMode('photographer')}>I fill it in · hand them a code</button>
          <div className="note">You type their details. Their code is waiting when you finish shooting.</div>
        </>
      ) : (
        <form className="col" style={{ flexGrow: 1 }} onSubmit={(e) => { e.preventDefault(); make('photographer'); }}>
          <div className="field"><label className="cap" htmlFor="n">Name</label><input id="n" autoFocus placeholder="First name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div className="field"><label className="cap" htmlFor="p">Phone</label><input id="p" type="tel" inputMode="tel" placeholder="202 555 0100" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
          <div className="field"><label className="cap" htmlFor="e">Email</label><input id="e" type="email" placeholder="optional" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          <div className="grow" />
          <button className="btn" disabled={busy}>{busy ? 'Creating' : 'Create their code'}</button>
        </form>
      )}
    </main>
  );
}

function Line({ venues, go }) {
  const [venueId, setVenueId] = useState(venues[0]?.id);
  const [line, setLine] = useState(null);
  const [base, setBase] = useState('');
  const load = async () => {
    if (!venueId) return;
    const r = await studio('/api/studio/line?venueId=' + venueId);
    setLine(r.line);
    setBase(r.homeBase || '');
  };
  usePoll(load, 5000, !!venueId);
  useEffect(() => {
    setLine(null);
    load().catch(() => {});
  }, [venueId]);
  const act = async (id, action) => {
    await studio('/api/studio/sessions/' + id, { action });
    load();
  };
  if (!venues.length) return <div className="note">Add a venue first.</div>;
  const label = { one: 'One', three: 'Three', all: 'Whole night' };
  const ios = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);
  const sms = (r) => `sms:${r.phone}${ios ? '&' : '?'}body=${encodeURIComponent(`You're up for your MUSE photos. Find me${base ? ' ' + base : ''} and hold up your screen. Your number is ${r.code}.`)}`;
  return (
    <>
      {venues.length > 1 && (
        <div className="chips">{venues.map((v) => <button key={v.id} className={'chip' + (v.id === venueId ? ' on' : '')} onClick={() => setVenueId(v.id)}>{v.name}</button>)}</div>
      )}
      {!line ? <div className="skel" style={{ height: 60 }} /> : !line.length ? (
        <div className="note">Nobody is waiting. Guests join by scanning the venue code on lanyards, table tents and cards.</div>
      ) : (
        <div className="list">
          {line.map((r, i) => (
            <div key={r.id} className="item" style={{ alignItems: 'flex-start' }}>
              <button className="link" style={{ textAlign: 'left', display: 'flex', gap: 12, alignItems: 'flex-start' }} onClick={() => go(r.id)}>
                {r.selfieUrl
                  ? <img src={r.selfieUrl} alt={`${r.name || 'Guest'} selfie`} style={{ width: 64, height: 64, objectFit: 'cover', borderBottom: `3px solid ${r.beacon.bg}` }} />
                  : <span aria-hidden="true" style={{ width: 64, height: 64, background: r.beacon.bg, flexShrink: 0 }} />}
                <span>
                  <span className="name">{i + 1}. {r.name || 'Guest'} <span className="dim" style={{ fontSize: 15 }}>{r.code}</span></span><br />
                  <span className={'cap ' + (r.paid ? 'gold' : 'dim')}>{r.status === 'up' ? 'Called · ' : ''}{r.paid ? 'Paid · ' + label[r.package] : 'List'} · {r.beacon.name}</span><br />
                  <span className="note">{[r.spot, r.look].filter(Boolean).join(' · ') || 'No location given'}</span>
                </span>
              </button>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {r.status === 'queued'
                  ? <button className="chip on" onClick={() => act(r.id, 'call_up')}>You&rsquo;re up</button>
                  : <button className="chip" onClick={() => act(r.id, 'line_done')}>Done</button>}
                {r.phone && <a className="chip" href={sms(r)}>Text</a>}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Venues({ d, reload, startNew, onStarted }) {
  const [edit, setEdit] = useState(startNew ? 'new' : null);
  useEffect(() => { if (startNew) onStarted && onStarted(); }, [startNew]);
  const [name, setName] = useState(d.me.name);
  const [work, setWork] = useState(d.me.workUrl || '');
  const [workErr, setWorkErr] = useState('');
  const saveWork = () => {
    if (work.trim() === (d.me.workUrl || '')) return;
    setWorkErr('');
    studio('/api/studio/overview', { workUrl: work.trim() }).then(reload).catch((e) => setWorkErr(e.message));
  };
  if (edit) return <VenueForm venue={edit === 'new' ? null : edit} back={() => { setEdit(null); reload(); }} />;
  return (
    <>
      <div className="list">
        {d.venues.map((v) => (
          <button key={v.id} className="item" onClick={() => setEdit(v)}>
            <span><span className="name">{v.name}</span><br /><span className="cap dim">{v.pricing_mode === 'guest_pays' ? `Guest pays · ${money(v.price_one)} / ${money(v.price_three)} / ${money(v.price_all)}` : v.pricing_mode === 'venue_comps' ? 'Venue comps' : 'Venue pays'}</span></span>
            <span className="cap dim">Edit</span>
          </button>
        ))}
      </div>
      <button className="btn2" onClick={() => setEdit('new')}>Add a venue</button>
      <div className="field" style={{ marginTop: 12 }}>
        <label className="cap" htmlFor="dn">Guests see you as</label>
        <input id="dn" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && studio('/api/studio/overview', { displayName: name }).then(reload)} />
      </div>
      <div className="field">
        <label className="cap" htmlFor="wk">Link to your work</label>
        <input id="wk" value={work} onChange={(e) => setWork(e.target.value)} onBlur={saveWork} placeholder="instagram.com/yourname or your site" inputMode="url" autoCapitalize="none" autoComplete="url" spellCheck={false} />
      </div>
      <div className="note">{workErr ? <span className="err">{workErr}</span> : 'Guests see a "See more of my work" link in their gallery. Leave it empty to hide it.'}</div>
      <div className="note">
        Concierge: {d.ready.concierge ? 'on' : 'off'} · Email: {d.ready.email ? 'on' : 'off'} · Payments: {d.ready.payments ? 'on' : 'off'}
      </div>
    </>
  );
}

function VenueForm({ venue, back }) {
  const [f, setF] = useState(() => ({
    id: venue?.id,
    name: venue?.name || '',
    slug: venue?.slug || '',
    pricing_mode: venue?.pricing_mode || 'guest_pays',
    one: (venue?.price_one ?? 800) / 100,
    three: (venue?.price_three ?? 1800) / 100,
    all: (venue?.price_all ?? 3500) / 100,
    free_story: venue?.free_story ?? true,
    free_list: venue?.free_list ?? true,
    logo_path: venue?.logo_path || null,
    watermark: venue?.watermark || 'center',
    home_base: venue?.home_base || '',
    min_age: venue?.min_age || 21,
    share_pct: venue?.share_pct || 0,
    retouch: (venue?.price_retouch || 0) / 100,
    hero_path: venue?.hero_path || null,
    preview_paths: venue?.preview_paths || [],
  }));
  const [thumbs, setThumbs] = useState(() => venue?.previewUrls || {});
  // Venue preview photos: shrunk on the phone to a sharp 2400px before upload, so they load fast and still look crisp.
  const pickPreviews = async (e) => {
    const list = [...(e.target.files || [])].slice(0, 6 - f.preview_paths.length);
    e.target.value = '';
    if (!list.length) return;
    setBusy(true);
    setErr('');
    try {
      const added = [];
      const local = {};
      for (const file of list) {
        const blob = await sharpen(file);
        const u = await studio('/api/studio/upload-url', { kind: 'preview', ext: 'jpg' });
        const up = await supa().storage.from('muse').uploadToSignedUrl(u.path, u.token, blob, { contentType: 'image/jpeg' });
        if (up.error) throw new Error('A photo did not upload. Try again.');
        added.push(u.path);
        local[u.path] = URL.createObjectURL(blob);
      }
      setThumbs((t) => ({ ...t, ...local }));
      set('preview_paths', [...f.preview_paths, ...added].slice(0, 6));
    } catch (e2) {
      setErr(e2.message);
    }
    setBusy(false);
  };
  const [heroName, setHeroName] = useState('');
  const [copied, setCopied] = useState(false);
  const [tableNo, setTableNo] = useState('');
  const [logoName, setLogoName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState(venue);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const pickLogo = (e) => pickFile(e, 'logo');
  const pickFile = async (e, kind) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErr('');
    try {
      const ext = (file.name.split('.').pop() || 'png').toLowerCase();
      const u = await studio('/api/studio/upload-url', { kind, ext });
      const up = await supa().storage.from('muse').uploadToSignedUrl(u.path, u.token, file, { contentType: file.type });
      if (up.error) throw new Error(kind === 'logo' ? 'Logo upload failed. Try a PNG or SVG.' : 'Image upload failed. Try a JPEG.');
      set(kind === 'logo' ? 'logo_path' : 'hero_path', u.path);
      (kind === 'logo' ? setLogoName : setHeroName)(file.name);
    } catch (e2) {
      setErr(e2.message);
    }
    setBusy(false);
  };
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const r = await studio('/api/studio/venues', {
        ...f,
        price_one: Math.round(f.one * 100),
        price_three: Math.round(f.three * 100),
        price_all: Math.round(f.all * 100),
        price_retouch: Math.round((Number(f.retouch) || 0) * 100),
      });
      setSaved(r.venue);
      set('id', r.venue.id);
      set('slug', r.venue.slug);
    } catch (e2) {
      setErr(e2.message);
    }
    setBusy(false);
  };
  const link = saved && typeof window !== 'undefined' ? `${window.location.origin}/v/${saved.slug}` : '';
  const modes = [['guest_pays', 'Guest pays'], ['venue_comps', 'Venue comps'], ['venue_pays', 'Venue pays']];
  return (
    <form className="col" onSubmit={save}>
      <div className="row"><button type="button" className="link cap" onClick={back}>← Venues</button><span className="row" style={{ gap: 14 }}><span className="cap dim">{venue ? 'Edit venue' : 'New venue'}</span><HowTo page="venue" /></span></div>
      <div className="field"><label className="cap" htmlFor="vn">Name</label><input id="vn" required value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="Chi-Cha" /></div>
      <div className="field"><label className="cap" htmlFor="vs">Link</label><input id="vs" value={f.slug} onChange={(e) => set('slug', e.target.value)} placeholder="chicha" autoCapitalize="none" /></div>
      <div className="note">The link name is printed into this venue&rsquo;s permanent code. Do not change it after printing.</div>
      <div className="field"><label className="cap" htmlFor="hb">I shoot</label><input id="hb" value={f.home_base} onChange={(e) => set('home_base', e.target.value)} placeholder="by the gold sign" style={{ fontSize: 18 }} /></div>
      <div className="note">Where guests should come when called. Shown as &ldquo;Find you by the gold sign&rdquo; on their screen and in your text.</div>
      <div className="chips">{modes.map(([id, label]) => <button type="button" key={id} className={'chip' + (f.pricing_mode === id ? ' on' : '')} onClick={() => set('pricing_mode', id)}>{label}</button>)}</div>
      {f.pricing_mode === 'guest_pays' ? (
        <>
          <div className="field"><label className="cap" htmlFor="p1">One $</label><input id="p1" type="number" min="1" step="1" value={f.one} onChange={(e) => set('one', e.target.value)} /></div>
          <div className="field"><label className="cap" htmlFor="p3">Three $</label><input id="p3" type="number" min="1" step="1" value={f.three} onChange={(e) => set('three', e.target.value)} /></div>
          <div className="field"><label className="cap" htmlFor="pa">Night $</label><input id="pa" type="number" min="1" step="1" value={f.all} onChange={(e) => set('all', e.target.value)} /></div>
          <div className="chips">
            <button type="button" className={'chip' + (f.free_story ? ' on' : '')} onClick={() => set('free_story', !f.free_story)}>Free Story photo {f.free_story ? 'on' : 'off'}</button>
            <button type="button" className={'chip' + (f.free_list ? ' on' : '')} onClick={() => set('free_list', !f.free_list)}>Free list {f.free_list ? 'on' : 'off'}</button>
          </div>
        </>
      ) : (
        <div className="note">Guests pay nothing. Every photo unlocks clean for them, and the venue settles with you directly.</div>
      )}
      <div className="cap" style={{ marginTop: 6 }}>Watermark on unpaid previews</div>
      <WatermarkPicker value={f.watermark} onChange={(id) => set('watermark', id)} />
      <div className="note">The default for this venue. You can change it for any one guest from their session.</div>
      <label className="btn2" style={{ cursor: 'pointer' }}>
        {logoName || (f.logo_path ? 'Replace watermark logo' : 'Upload watermark logo')}
        <input type="file" accept="image/png,image/svg+xml,image/webp" hidden onChange={pickLogo} />
      </label>
      <div className="note">Transparent PNG or SVG. It is stamped on every preview shot at this venue.</div>
      <div className="cap" style={{ marginTop: 6 }}>Preview photos · {f.preview_paths.length} of 6</div>
      {f.preview_paths.length > 0 && (
        <div className="thumbs">
          {f.preview_paths.map((p, i) => (
            <div key={p} className="thumb">
              {thumbs[p] && <img src={thumbs[p]} alt={`Preview ${i + 1}`} />}
              <button type="button" className="cap flag" onClick={() => set('preview_paths', f.preview_paths.filter((x) => x !== p))}>Remove</button>
            </div>
          ))}
        </div>
      )}
      {f.preview_paths.length < 6 && (
        <label className="btn2" style={{ cursor: 'pointer' }}>
          Add preview photos
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={pickPreviews} />
        </label>
      )}
      <div className="note">Your best frames from this room. They play on the MUSE home page and behind this venue&rsquo;s sign-up. Only use photos of people who said yes to being shown. Save the venue to put them live.</div>
      <label className="btn2" style={{ cursor: 'pointer' }}>
        {heroName || (f.hero_path ? 'Replace hero photo' : 'Upload hero photo')}
        <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pickFile(e, 'hero')} />
      </label>
      <div className="note">Your best frame from this room. It is the first thing guests see when they scan. Use a photo you have permission to show.</div>
      <div className="chips">
        {[21, 18].map((a) => <button type="button" key={a} className={'chip' + (Number(f.min_age) === a ? ' on' : '')} onClick={() => set('min_age', a)}>{a}+ venue</button>)}
      </div>
      {f.pricing_mode === 'guest_pays' && (
        <>
          <div className="field"><label className="cap" htmlFor="rt">Retouch $</label><input id="rt" type="number" min="0" step="1" value={f.retouch} onChange={(e) => set('retouch', e.target.value)} /></div>
          <div className="note">Paid add-on on photos a guest already owns. You upload the edit and it replaces theirs. 0 switches it off.</div>
          <div className="field"><label className="cap" htmlFor="sp">Venue %</label><input id="sp" type="number" min="0" max="100" step="1" value={f.share_pct} onChange={(e) => set('share_pct', e.target.value)} /></div>
          <div className="note">The venue&rsquo;s cut of guest sales, shown on the owner&rsquo;s page. You settle it with them; MUSE does not pay it out.</div>
        </>
      )}
      {err && <div className="err">{err}</div>}
      <button className="btn" disabled={busy}>{busy ? 'Saving' : 'Save venue'}</button>
      {saved && (
        <>
          <div className="hair" />
          <div className="cap dim">Permanent code · lanyards, tents, cards</div>
          <QR value={link} label={`Code for ${saved.name}`} />
          <div className="note" style={{ textAlign: 'center', overflowWrap: 'anywhere' }}>{link}</div>
          <div className="hair" />
          <div className="cap dim">Table code · tells you which table they are at</div>
          <div className="field"><label className="cap" htmlFor="tn">Table</label><input id="tn" inputMode="numeric" placeholder="12" value={tableNo} onChange={(e) => setTableNo(e.target.value.replace(/[^\w-]/g, '').slice(0, 12))} /></div>
          {saved.owner_key && (
            <>
              <div className="hair" />
              <div className="cap dim">Owner&rsquo;s page · numbers only, no guest details</div>
              <div className="note" style={{ overflowWrap: 'anywhere' }}>{`${window.location.origin}/o/${saved.owner_key}`}</div>
              <button type="button" className="btn2" onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/o/${saved.owner_key}`).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>{copied ? 'Copied' : 'Copy owner link'}</button>
            </>
          )}
          {tableNo && <><QR value={`${link}?t=${tableNo}`} label={`Code for table ${tableNo}`} /><div className="note" style={{ textAlign: 'center', overflowWrap: 'anywhere' }}>{link}?t={tableNo}</div></>}
        </>
      )}
    </form>
  );
}

const EVENT = {
  consent: 'Guest said yes',
  purchase: 'Sale',
  refund: 'Automatic refund',
  gift: 'Gifted a gallery',
  revoked: 'Access revoked',
  first_photo: 'First photo delivered',
  retouch_delivered: 'Retouch delivered',
  session_deleted: 'Session deleted',
  guest_deleted_data: 'Guest deleted their data',
  takedown_requested: 'Takedown requested',
  takedown_closed: 'Takedown closed',
  photographer_approved: 'Photographer approved',
  photographer_paused: 'Photographer paused',
  error: 'Error',
};

function More({ d, go }) {
  const [a, setA] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => studio('/api/studio/account').then(setA).catch((e) => setErr(e.message));
  useEffect(() => {
    load();
  }, []);
  const act = async (body) => {
    setBusy(true);
    setErr('');
    try {
      const r = await studio('/api/studio/account', body);
      if (r.url) {
        window.location.href = r.url;
        return;
      }
      await load();
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };
  if (!a) return err ? <div className="err">{err}</div> : <div className="skel" style={{ height: 60 }} />;
  const waiting = (a.photographers || []).filter((p) => p.status === 'pending');
  const others = (a.photographers || []).filter((p) => p.status !== 'pending' && p.email !== d.me.email);
  const when = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return (
    <>
      {err && <div className="err">{err}</div>}
      <div className="cap dim">Switched on</div>
      <div className="chips">
        {[['Payments', d.ready.payments], ['Email', d.ready.email], ['Texts', d.ready.texts], ['Concierge', d.ready.concierge]].map(([k, on]) => <span key={k} className={'chip' + (on ? ' on' : '')}>{k} {on ? 'on' : 'off'}</span>)}
      </div>

      {!a.admin && (
        <>
          <div className="hair" />
          <div className="cap dim">Payouts</div>
          <div className="note">{a.payouts.ready ? `Sales pay out to your bank through Stripe${a.payouts.feePct ? `, less a ${a.payouts.feePct}% platform fee` : ''}.` : 'Connect a bank account before your first night so guest payments reach you.'}</div>
          {!a.payouts.ready && <button className="btn" disabled={busy} onClick={() => act({ action: 'connect' })}>{a.payouts.connected ? 'Finish payout setup' : 'Set up payouts'}</button>}
        </>
      )}

      {a.admin && (
        <>
          {a.takedowns.length > 0 && (
            <>
              <div className="hair" />
              <div className="cap gold">Takedown requests · answer within 24 hours</div>
              <div className="list">
                {a.takedowns.map((t) => (
                  <div key={t.id} className="item" style={{ alignItems: 'flex-start' }}>
                    <span><span className="name" style={{ fontSize: 18 }}>{t.name || 'No name'} · {t.contact}</span><br /><span className="note">{[t.venue, t.night].filter(Boolean).join(' · ')}</span><br /><span className="note" style={{ color: 'var(--soft)' }}>{t.detail}</span></span>
                    <button className="chip" disabled={busy} onClick={() => act({ action: 'takedown_done', id: t.id })}>Done</button>
                  </div>
                ))}
              </div>
            </>
          )}
          <div className="hair" />
          <div className="cap dim">Photographers</div>
          {!waiting.length && !others.length && <div className="note">Nobody else yet. Any photographer who signs in at /studio lands here for your approval.</div>}
          <div className="list">
            {waiting.map((p) => (
              <div key={p.id} className="item"><span><span className="name" style={{ fontSize: 18 }}>{p.email}</span><br /><span className="cap gold">Waiting</span></span><button className="chip on" disabled={busy} onClick={() => act({ action: 'approve', id: p.id })}>Approve</button></div>
            ))}
            {others.map((p) => (
              <div key={p.id} className="item"><span><span className="name" style={{ fontSize: 18 }}>{p.display_name} · {p.email}</span><br /><span className="cap dim">{p.status}{p.payouts_ready ? ' · payouts ready' : ' · no payouts yet'}</span></span>{p.status === 'active' ? <button className="chip" disabled={busy} onClick={() => act({ action: 'pause', id: p.id })}>Pause</button> : <button className="chip on" disabled={busy} onClick={() => act({ action: 'approve', id: p.id })}>Switch on</button>}</div>
            ))}
          </div>
        </>
      )}

      <div className="hair" />
      <div className="cap dim">Activity</div>
      {!a.events.length && <div className="note">Nothing yet. Sales, refunds, consents and errors are logged here.</div>}
      <div className="list">
        {a.events.map((e) => (
          <button key={e.id} className="item" style={{ padding: '10px 0' }} disabled={!e.session_id} onClick={() => e.session_id && go('/studio/s/' + e.session_id)}>
            <span><span className={e.kind === 'error' ? 'err' : ''} style={{ fontSize: 14 }}>{EVENT[e.kind] || e.kind}{e.detail?.amount ? ' · ' + money(e.detail.amount) : ''}{e.detail?.code ? ' · ' + e.detail.code : ''}</span>{e.kind === 'error' && <><br /><span className="note">{e.detail?.where}: {e.detail?.message}</span></>}</span>
            <span className="note" style={{ whiteSpace: 'nowrap' }}>{when(e.created_at)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

// Resize a photo in the browser: long edge 2400px, high-quality JPEG. Small files, no visible softness on a phone.
async function sharpen(file, max = 2400) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not read that photo.'))), 'image/jpeg', 0.9));
}

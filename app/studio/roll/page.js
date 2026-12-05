'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import jsQR from 'jsqr';
import { studio } from '@/lib/client';
import { HowTo } from '@/components/ui';
import { sendPhoto, keyFor } from '@/lib/uploads';
import { groupBySlates, tokenFromScan } from '@/lib/rules';

// Reads a guest code out of a photo, if there is one. Tries the whole frame, then the middle of it.
async function scan(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const read = (sx, sy, sw, sh, max) => {
      const k = Math.min(1, max / Math.max(sw, sh));
      const c = document.createElement('canvas');
      c.width = Math.round(sw * k);
      c.height = Math.round(sh * k);
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height);
      return jsQR(d.data, c.width, c.height)?.data || null;
    };
    const w = img.naturalWidth, h = img.naturalHeight;
    return tokenFromScan(read(0, 0, w, h, 1400) || read(w * 0.2, h * 0.2, w * 0.6, h * 0.6, 1600));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function Roll() {
  const router = useRouter();
  const [stage, setStage] = useState('pick'); // pick | scanning | review | sending | done
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [plan, setPlan] = useState(null);
  const [err, setErr] = useState('');
  const [failed, setFailed] = useState([]);
  const files = useRef(new Map());

  const pick = async (e) => {
    const list = [...(e.target.files || [])].sort((a, b) => a.lastModified - b.lastModified || a.name.localeCompare(b.name, undefined, { numeric: true }));
    e.target.value = '';
    if (!list.length) return;
    setErr('');
    setStage('scanning');
    setProgress({ done: 0, total: list.length });
    files.current = new Map();
    const items = [];
    for (let i = 0; i < list.length; i++) {
      const key = keyFor(list[i]);
      files.current.set(key, list[i]);
      items.push({ key, token: await scan(list[i]) });
      setProgress({ done: i + 1, total: list.length });
    }
    try {
      const tokens = [...new Set(items.map((x) => x.token).filter(Boolean))];
      const { sessions } = tokens.length ? await studio('/api/studio/resolve', { tokens }) : { sessions: {} };
      // A code that is not one of yours ends the current guest's run instead of joining it.
      const { groups, unassigned } = groupBySlates(items.map((x) => (x.token && !sessions[x.token] ? { ...x, token: '?' } : x)));
      const stray = groups.find((g) => g.token === '?')?.keys || [];
      setPlan({
        groups: groups.filter((g) => g.token !== '?').map((g) => ({ ...g, ...sessions[g.token] })),
        unassigned: [...unassigned, ...stray],
        codes: items.filter((x) => x.token).length,
      });
      setStage('review');
    } catch (e2) {
      setErr(e2.message);
      setStage('pick');
    }
  };

  const send = async () => {
    setStage('sending');
    const jobs = plan.groups.flatMap((g) => g.keys.map((key) => ({ key, sessionId: g.id })));
    setProgress({ done: 0, total: jobs.length });
    const bad = [];
    let done = 0;
    const worker = async () => {
      while (jobs.length) {
        const j = jobs.shift();
        let ok = false;
        for (let n = 0; n < 3 && !ok; n++) {
          try {
            await sendPhoto(j.sessionId, j.key, files.current.get(j.key));
            ok = true;
          } catch {
            await new Promise((r) => setTimeout(r, 1500 * (n + 1)));
          }
        }
        if (!ok) bad.push(j);
        setProgress((p) => ({ ...p, done: ++done }));
      }
    };
    await Promise.all([worker(), worker()]);
    setFailed(bad);
    setStage('done');
  };

  const total = plan ? plan.groups.reduce((a, g) => a + g.keys.length, 0) : 0;
  return (
    <main className="screen">
      <div className="row"><button className="link cap" onClick={() => router.push('/studio')}>← Studio</button><span className="row" style={{ gap: 14 }}><span className="cap dim">Auto-sort</span><HowTo page="roll" /></span></div>
      <div className="hair" />
      {stage === 'pick' && (
        <>
          <h2 className="display in">Drop the<br /><em>whole roll.</em></h2>
          <p className="soft" style={{ margin: 0 }}>Before each guest, shoot the code on their phone. Then shoot them. Pick every photo from the night here and each one files itself to the right guest.</p>
          <div>
            <div className="step"><span className="n">1</span><span>Guest holds up their screen. Shoot the code, close enough to fill a third of the frame.</span></div>
            <div className="step"><span className="n">2</span><span>Shoot the guest. Everything until the next code is theirs.</span></div>
            <div className="step"><span className="n">3</span><span>Select all the photos here. Code frames are thrown away, never delivered.</span></div>
          </div>
          {err && <div className="err">{err}</div>}
          <div className="grow" />
          <label className="btn" style={{ cursor: 'pointer' }}>Choose photos<input type="file" accept="image/jpeg,image/png" multiple hidden onChange={pick} /></label>
        </>
      )}
      {(stage === 'scanning' || stage === 'sending') && (
        <>
          <div className="grow" />
          <h2 className="display">{stage === 'scanning' ? <>Reading<br /><em>codes.</em></> : <>Sending<br /><em>photos.</em></>}</h2>
          <div className="num gold">{progress.done}<span className="note"> of {progress.total}</span></div>
          <div className="note">Keep this page open.</div>
          <div className="grow" />
        </>
      )}
      {stage === 'review' && plan && (
        <>
          <h2 className="display">{plan.groups.length ? <>{total} photos,<br /><em>{plan.groups.length} guest{plan.groups.length === 1 ? '' : 's'}.</em></> : <>No codes<br /><em>found.</em></>}</h2>
          <div className="list">
            {plan.groups.map((g) => (
              <div key={g.token} className="item"><span className="name">{g.name || 'Guest'} <span className="dim" style={{ fontSize: 15 }}>{g.code}</span></span><span className="num" style={{ fontSize: 26 }}>{g.keys.length}</span></div>
            ))}
            {plan.unassigned.length > 0 && <div className="item"><span><span className="name dim">Not sent</span><br /><span className="note">Shot before any code, or after a code that is not yours</span></span><span className="num dim" style={{ fontSize: 26 }}>{plan.unassigned.length}</span></div>}
          </div>
          <div className="note">{plan.codes} code frame{plan.codes === 1 ? '' : 's'} found and set aside. Check the counts look right before sending.</div>
          <div className="grow" />
          {plan.groups.length > 0 && <button className="btn" disabled={!total} onClick={send}>Send {total} photo{total === 1 ? '' : 's'}</button>}
          <button className="btn2" onClick={() => { setPlan(null); setStage('pick'); }}>Start over</button>
        </>
      )}
      {stage === 'done' && (
        <>
          <div className="grow" />
          <h2 className="display">{failed.length ? <>{progress.total - failed.length} sent,<br /><em>{failed.length} stuck.</em></> : <>All<br /><em>delivered.</em></>}</h2>
          <p className="soft" style={{ margin: 0 }}>{failed.length ? 'The stuck ones did not upload after three tries. Check your signal and send the roll again; photos already delivered will not double up.' : 'Every photo is on its guest’s phone.'}</p>
          <div className="grow" />
          <button className="btn" onClick={() => router.push('/studio')}>Back to studio</button>
          <button className="btn2" onClick={() => { setPlan(null); setFailed([]); setStage('pick'); }}>Sort another roll</button>
        </>
      )}
    </main>
  );
}

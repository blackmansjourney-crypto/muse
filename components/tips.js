'use client';
import { money } from '@/lib/client';

// An optional tip. All of it goes to the photographer.
export function TipChips({ who, presets = [300, 500, 1000], tip, setTip }) {
  return (
    <div className="tipchips">
      <span className="cap dim">Tip {who}?</span>
      <div className="chips" role="radiogroup" aria-label={`Tip for ${who}`}>
        {[0, ...presets].map((c) => (
          <button key={c} type="button" role="radio" aria-checked={tip === c} className={'chip' + (tip === c ? ' on' : '')} onClick={() => setTip(c)}>{c ? money(c) : 'No tip'}</button>
        ))}
      </div>
    </div>
  );
}

// After the photos are theirs (or free): a quiet way to say thanks.
export function TipBox({ who, tips, tip, setTip, busy, send }) {
  if (tips?.given) return <div className="cap gold" style={{ textAlign: 'center' }}>Thank you · {who} got your {money(tips.given)} tip</div>;
  return (
    <div className="tipbox">
      <div className="hair" />
      <TipChips who={who} presets={tips?.presets} tip={tip} setTip={setTip} />
      {tip > 0 && <button className="btn2" disabled={busy} onClick={send}>{busy ? 'Opening checkout' : `Send ${who} ${money(tip)}`}</button>}
      <div className="note">Optional. Every dollar goes to {who}.</div>
    </div>
  );
}


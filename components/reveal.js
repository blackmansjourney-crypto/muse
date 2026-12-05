'use client';

// The signature moment: the guest's best photo arrives like a print developing.
// A flash, then the image comes up out of the dark, then the words.
export function Reveal({ photo, count, venue, who, enter }) {
  const many = count > 1;
  return (
    <main className="screen reveal">
      {photo?.url && <img className="revealimg develop" src={photo.url} alt="Your photo from tonight" />}
      <div className="flash" aria-hidden="true" />
      <div className="heroshade" aria-hidden="true" />
      <div className="row cap over late1"><span>{venue?.name}</span><span className="gold">Just caught</span></div>
      <div className="grow" />
      <div className="col over">
        <div className="rule late2" />
        <h1 className="display late2" style={{ fontSize: 58 }}>That&rsquo;s<br /><em>you.</em></h1>
        <p className="soft late3" style={{ margin: 0 }}>
          {many ? `${who} caught ${count} of you tonight. This one's the keeper.` : `${who} caught this a minute ago. Nobody else has it.`}
        </p>
        <button className="btn late4" onClick={enter}>{many ? `See all ${count}` : 'See it'}</button>
      </div>
    </main>
  );
}

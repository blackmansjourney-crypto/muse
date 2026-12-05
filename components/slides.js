'use client';
import { useEffect, useState } from 'react';

// Venue photos behind the home page, one at a time, with a slow crossfade and the room's name.
export function VenueSlides({ slides }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (slides.length < 2) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % slides.length), 5200);
    return () => clearInterval(t);
  }, [slides.length]);
  if (!slides.length) return <div className="hero" aria-hidden="true" style={{ opacity: 0.55 }} />;
  return (
    <>
      <div className="slides" aria-hidden="true">
        {slides.map((s, n) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={s.url} src={s.url} alt="" className={'slide' + (n === i ? ' on' : '')} loading={n === 0 ? 'eager' : 'lazy'} fetchPriority={n === 0 ? 'high' : 'auto'} decoding="async" />
        ))}
      </div>
      <div className="slidecap cap over" aria-live="off">Shot at {slides[i].venue}</div>
    </>
  );
}

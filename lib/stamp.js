// The MUSE signature: a hand-drawn ring, the venue's name and the night's date, scrawled.
// Every stroke is a drawn line, so no font is needed where the photo is made.
// Pure and deterministic: the same venue and date always give the same hand.

const O = [[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]];
const P = [[0, 6], [0, 0], [3, 0], [4, 1], [4, 2], [3, 3], [0, 3]];
const GLYPHS = {
  A: [[[0, 6], [2, 0], [4, 6]], [[1, 4], [3, 4]]],
  B: [[[0, 6], [0, 0], [3, 0], [4, 1], [4, 2], [3, 3], [0, 3]], [[3, 3], [4, 4], [4, 5], [3, 6], [0, 6]]],
  C: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5]]],
  D: [[[0, 0], [0, 6], [2, 6], [4, 4], [4, 2], [2, 0], [0, 0]]],
  E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3, 3]]],
  F: [[[4, 0], [0, 0], [0, 6]], [[0, 3], [3, 3]]],
  G: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 3], [2, 3]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[2, 0], [2, 6]], [[1, 0], [3, 0]], [[1, 6], [3, 6]]],
  J: [[[4, 0], [4, 5], [3, 6], [1, 6], [0, 5]]],
  K: [[[0, 0], [0, 6]], [[4, 0], [0, 3], [4, 6]]],
  L: [[[0, 0], [0, 6], [4, 6]]],
  M: [[[0, 6], [0, 0], [2, 3], [4, 0], [4, 6]]],
  N: [[[0, 6], [0, 0], [4, 6], [4, 0]]],
  O: [O],
  P: [P],
  Q: [O, [[2, 4], [4, 6]]],
  R: [P, [[2, 3], [4, 6]]],
  S: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 2], [1, 3], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5]]],
  T: [[[0, 0], [4, 0]], [[2, 0], [2, 6]]],
  U: [[[0, 0], [0, 5], [1, 6], [3, 6], [4, 5], [4, 0]]],
  V: [[[0, 0], [2, 6], [4, 0]]],
  W: [[[0, 0], [1, 6], [2, 3], [3, 6], [4, 0]]],
  X: [[[0, 0], [4, 6]], [[4, 0], [0, 6]]],
  Y: [[[0, 0], [2, 3], [4, 0]], [[2, 3], [2, 6]]],
  Z: [[[0, 0], [4, 0], [0, 6], [4, 6]]],
  0: [O],
  1: [[[1, 1], [2, 0], [2, 6]], [[1, 6], [3, 6]]],
  2: [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [0, 6], [4, 6]]],
  3: [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [2, 3]], [[3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5]]],
  4: [[[3, 6], [3, 0], [0, 4], [4, 4]]],
  5: [[[4, 0], [0, 0], [0, 3], [3, 3], [4, 4], [4, 5], [3, 6], [1, 6], [0, 5]]],
  6: [[[4, 1], [3, 0], [1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]]],
  7: [[[0, 0], [4, 0], [1, 6]]],
  8: [[[1, 3], [0, 2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3], [1, 3], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3]]],
  9: [[[4, 3], [1, 3], [0, 2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5]]],
  '.': [[[2, 5.4], [2.2, 6]]],
  '-': [[[1, 3], [3, 3]]],
  '+': [[[0.5, 3], [3.5, 3]], [[2, 1.5], [2, 4.5]]],
  "'": [[[2, 0], [1.8, 1.5]]],
};

// A small seeded random, so the hand wobbles the same way every time for the same words.
function rng(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Letters we can draw: capitals, digits and a few marks. Accents are dropped, "&" becomes "+".
export function scrawlable(text, max = 22) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/&/g, '+')
    .replace(/[–—_/]/g, '-')
    .replace(/[^A-Z0-9.+' -]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

const r1 = (n) => Math.round(n * 10) / 10;

// One line of scrawl as SVG path data. x, y is the top-left; size is the letter height.
export function scrawl(text, x, y, size, seed = text) {
  const rand = rng(seed);
  const u = size / 6;
  let cx = x;
  let d = '';
  for (const ch of scrawlable(text, 40)) {
    if (ch === ' ') {
      cx += u * 3.2;
      continue;
    }
    const lift = (rand() - 0.5) * u * 0.9;
    const lean = (rand() - 0.5) * 0.16;
    for (const stroke of GLYPHS[ch] || []) {
      stroke.forEach(([gx, gy], i) => {
        const px = cx + (gx + (6 - gy) * lean + (rand() - 0.5) * 0.36) * u;
        const py = y + lift + (gy + (rand() - 0.5) * 0.36) * u;
        d += (i ? 'L' : 'M') + r1(px) + ' ' + r1(py);
      });
    }
    cx += u * (5.4 + rand() * 0.7);
  }
  return { d, width: cx - x };
}

// A ring drawn twice round by hand, never quite closing.
function ring(cx, cy, r, rand) {
  let d = '';
  const steps = 44;
  for (let i = 0; i <= steps; i++) {
    const a = -1.9 + (i / steps) * Math.PI * 3.7;
    const rr = r * (1 + (rand() - 0.5) * 0.09 - (i / steps) * 0.07);
    d += (i ? 'L' : 'M') + r1(cx + Math.cos(a) * rr * 1.04) + ' ' + r1(cy + Math.sin(a) * rr);
  }
  return d;
}

// "12.03.26" for the night a session belongs to. Before 7am counts as the evening before.
export function nightLabel(when, tz = 'America/New_York') {
  const d = new Date(new Date(when || Date.now()).getTime() - 7 * 3600000);
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, year: '2-digit', month: '2-digit', day: '2-digit' }).formatToParts(d).map((x) => [x.type, x.value])
  );
  return `${p.month}.${p.day}.${p.year}`;
}

// The whole stamp as an SVG the size of the photo, sitting bottom-left over a soft shade.
export function stampSvg(w, h, { venue = '', date = '' } = {}) {
  const name = scrawlable(venue) || 'MUSE';
  const rand = rng(name + date);
  const pad = Math.round(w * 0.055);
  const r = w * 0.058;
  const cx = pad + r;
  const cy = h - pad - r;
  const tx = cx + r * 1.55;
  const room = w - tx - pad - w * 0.22; // leaves the corner free for the MUSE mark
  let size = w * 0.04;
  let line = scrawl(name, tx, 0, size, name);
  if (line.width > room) {
    size *= room / line.width;
  }
  line = scrawl(name, tx, cy - size * 1.05, size, name);
  const ds = w * 0.03;
  const dateLine = date ? scrawl(date, tx, cy + ds * 0.45, ds, date + name) : { d: '' };
  const m = scrawl('M', cx - r * 0.42, cy - r * 0.6, r * 1.2, 'm' + name);
  const sw = Math.max(2, w * 0.0052);
  const shade = Math.round(h * 0.26);
  const pen = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${r1(width)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A0A0A" stop-opacity="0"/><stop offset="1" stop-color="#0A0A0A" stop-opacity="0.72"/></linearGradient></defs>` +
    `<rect x="0" y="${h - shade}" width="${w}" height="${shade}" fill="url(#s)"/>` +
    pen(ring(cx, cy, r, rand), '#C9A961', sw) +
    pen(m.d, '#C9A961', sw * 1.1) +
    pen(line.d, '#F2EEE6', sw * 1.15) +
    (dateLine.d ? pen(dateLine.d, '#C9A961', sw * 0.9) : '') +
    `</svg>`
  );
}

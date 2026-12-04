import { WORDMARK_PATH, WORDMARK_W, WORDMARK_H } from './wordmark.js';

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
export function scrawl(text, x, y, size, seed = text, rough = 0) {
  const rand = rng(seed);
  const base = size / 6;
  let cx = x;
  let d = '';
  for (const ch of scrawlable(text, 40)) {
    if (ch === ' ') {
      cx += base * 3.2;
      continue;
    }
    const u = base * (1 + (rand() - 0.5) * 0.5 * rough);
    const lift = (rand() - 0.5) * base * (0.9 + 1.6 * rough) + (base - u) * 6;
    const lean = (rand() - 0.5) * (0.16 + 0.3 * rough);
    const wob = 0.36 + 0.5 * rough;
    const twice = rough && rand() < 0.3 ? 2 : 1;
    for (let pass = 0; pass < twice; pass++) {
      const ox = pass * base * 0.35;
      for (const stroke of GLYPHS[ch] || []) {
        stroke.forEach(([gx, gy], i) => {
          const px = cx + ox + (gx + (6 - gy) * lean + (rand() - 0.5) * wob) * u;
          const py = y + lift + (gy + (rand() - 0.5) * wob) * u;
          d += (i ? 'L' : 'M') + r1(px) + ' ' + r1(py);
        });
      }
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

// Second and third ways of drawing a letter, so the same letter is not always the same shape.
const ALT = {
  A: [[[[0, 6], [1, 0], [3, 0], [4, 6]], [[0.5, 3.5], [3.5, 3.5]]], [[[0, 6], [2.4, 0], [4, 6]], [[0.4, 4.6], [4, 3.4]]]],
  B: [[[[0, 0], [0, 6]], [[0, 0], [3.4, 1.4], [0, 3], [4, 4.6], [0, 6]]]],
  C: [[[[4, 0], [0, 0], [0, 6], [4, 6]]], [[[4, 0.6], [1, 0], [0, 3], [1, 6], [4, 5.4]]]],
  D: [[[[0, 0], [0, 6]], [[0, 0], [4, 3], [0, 6]]]],
  E: [[[[0, 0], [0, 6]], [[0, 0], [4, 0]], [[0, 3], [3, 3]], [[0, 6], [4, 6]]], [[[4, 0], [1, 0.4], [0, 1.6], [2, 3], [0, 4.4], [1, 5.6], [4, 6]]]],
  G: [[[[4, 0], [0, 0], [0, 6], [4, 6], [4, 3], [2, 3]]]],
  H: [[[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3.6], [4, 2.4]]]],
  I: [[[[2, 0], [2, 6]]]],
  K: [[[[0, 0], [0, 6]], [[4, 0], [0, 3.4]], [[1.4, 2.6], [4, 6]]]],
  L: [[[[0.6, 0], [0, 6], [4, 5.4]]]],
  M: [[[[0, 6], [1, 0], [2, 4], [3, 0], [4, 6]]]],
  N: [[[[0, 6], [0.4, 0], [3.6, 6], [4, 0]]]],
  O: [[[[0, 0], [4, 0], [4, 6], [0, 6], [0, 0]]], [[[2, 0], [4, 3], [2, 6], [0, 3], [2, 0], [3, 0.6]]]],
  P: [[[[0, 6], [0, 0], [4, 0], [4, 3], [0, 3]]]],
  R: [[[[0, 6], [0, 0], [4, 0], [4, 3], [0, 3]], [[1.4, 3], [4, 6]]]],
  S: [[[[4, 0], [0, 0], [0, 3], [4, 3], [4, 6], [0, 6]]]],
  T: [[[[0, 0.4], [4, 0]], [[2.2, 0], [1.8, 6]]]],
  U: [[[[0, 0], [0, 6], [4, 6], [4, 0]]]],
  V: [[[[0, 0], [1.6, 6], [4, 0]]]],
  W: [[[[0, 0], [0.6, 6], [2, 2], [3.4, 6], [4, 0]]]],
  Y: [[[[0, 0], [2, 3]], [[4, 0], [1, 6]]]],
};

// A line written by a hand in a hurry: each letter picks a shape, a size, a lean and a pen pressure.
// Returns one path per letter, with a weight, drawn from 0,0.
function hand(text, size, seed, plain = '') {
  const rand = rng(seed);
  const base = size / 6;
  let cx = 0;
  const out = [];
  for (const ch of scrawlable(text, 40)) {
    if (ch === ' ') {
      cx += base * 3.4;
      continue;
    }
    const shapes = [GLYPHS[ch] || [], ...(ALT[ch] || [])];
    const pickAt = Math.floor(rand() * shapes.length);
    const shape = plain.includes(ch) ? shapes[0] : shapes[pickAt];
    const u = base * (0.74 + rand() * 0.6);
    const lift = (rand() - 0.5) * base * 2.2 + (base - u) * 6;
    const lean = (rand() - 0.5) * 0.5;
    const twice = rand() < 0.28 ? 2 : 1;
    let d = '';
    for (let pass = 0; pass < twice; pass++) {
      const ox = pass * base * 0.4;
      for (const stroke of shape) {
        stroke.forEach(([gx, gy], i) => {
          d += (i ? 'L' : 'M') + r1(cx + ox + (gx + (6 - gy) * lean + (rand() - 0.5) * 0.8) * u) + ' ' + r1(lift + (gy + (rand() - 0.5) * 0.8) * u);
        });
      }
    }
    out.push({ d, k: 0.55 + rand() * 1.15 });
    cx += u * (5.3 + rand() * 0.9);
  }
  return { paths: out, width: cx };
}

// A fast line drawn by hand between two points, gone over twice.
function slash(x1, y1, x2, y2, rand, wob) {
  let d = '';
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      d += (i ? 'L' : 'M') + r1(x1 + (x2 - x1) * t + (rand() - 0.5) * wob) + ' ' + r1(y1 + (y2 - y1) * t + (rand() - 0.5) * wob + pass * wob * 0.8);
    }
  }
  return d;
}

// A box slapped round something: open at one corner, overshooting the others.
function slapBox(w, h, rand) {
  const o = () => h * (0.08 + rand() * 0.2);
  const j = () => (rand() - 0.5) * h * 0.16;
  return (
    `M${r1(-o())} ${r1(j())}L${r1(w + o())} ${r1(j())}` +
    `M${r1(w + j())} ${r1(-o())}L${r1(w + j())} ${r1(h + o())}` +
    `M${r1(w + o())} ${r1(h + j())}L${r1(-o())} ${r1(h + j())}` +
    `M${r1(j())} ${r1(h + o())}L${r1(j())} ${r1(h * 0.32)}`
  );
}

// The raw version: no badge, written fast. A false start struck out in red, the venue's name
// gone over but always readable, the word CAUGHT boxed with the box running off the edge,
// the date up the side, and the photographer's initials. On wide photos it all shrinks
// and stays in the bottom band so it never sits on the people.
export function rawStampSvg(w, h, { venue = '', date = '', by = '', guest = '', no = '', word = 'CAUGHT' } = {}) {
  const place = scrawlable(venue) || 'MUSE';
  const person = scrawlable(guest, 14);
  const name = person || place; // signed to the guest when we know their name, to the venue when we don't
  const tag = scrawlable(word, 10) || 'CAUGHT';
  const rand = rng('raw5' + name + place + date + no);
  const base = Math.min(w, h * 0.8);
  const pad = Math.round(base * 0.05);
  const sw = Math.max(2.5, base * 0.0058);
  const left = pad + base * 0.075; // room for the date running up the side
  const room = w - left - pad;
  let size = base * (person ? 0.085 : 0.066);
  const probe = scrawl(name, 0, 0, size, name, 1).width;
  if (probe > room) size *= room / probe;
  const sub = base * 0.026; // the small lines under the name
  const baseY = h - pad - size * 1.5 - sub * (person ? 4.4 : 2.6);
  const line = scrawl(name, 0, 0, size, name, 1);
  const group = (inner, tf) => `<g transform="${tf}" fill="none" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;
  const one = (d, color, weight) => (d ? `<path d="${d}" stroke="${color}" stroke-width="${r1(weight)}"/>` : '');
  const many = (hd, color, weight) => hd.paths.map((p) => `<path d="${p.d}" stroke="${color}" stroke-width="${r1(weight * p.k)}"/>`).join('');

  const st = size * 0.5;
  const start = hand(name.split(/[ -]/)[0].slice(0, Math.max(2, Math.min(4, name.length - 1))), st, 'fs' + name);
  const startTf = `translate(${r1(left + size * 0.4)} ${r1(baseY - st * 2.1)}) rotate(-4)`;
  const strike = slash(-st * 0.4, st * 0.45, start.width + st * 0.3, st * 0.2, rand, st * 0.14);

  // top right: the guest's number for the night when there is one, otherwise the word, boxed
  const boxText = person && no ? 'NO. ' + scrawlable(no, 4) : tag;
  const cs = base * 0.05;
  const boxed = hand(boxText, cs, 'box' + boxText + date + name, 'CGHNO');
  const cx = w - pad - boxed.width;
  const cy = baseY - cs * 2.4;
  const boxTf = `translate(${r1(cx)} ${r1(cy)}) rotate(4)`;
  const box = slapBox(boxed.width + cs * 2.4, cs * 1.2, rand);

  const ds = base * 0.034;
  const dl = date ? hand(date, ds, date + name) : null;
  const who = scrawlable(by, 6);
  const under = slash(-size * 0.2, size * 1.38, line.width * 0.9, size * 1.22, rand, size * 0.08);
  let y = baseY + size * 1.5 + sub * 0.9;
  let small = '';
  if (person) {
    let at = hand(tag + ' AT ' + place, sub * 1.25, 'at' + place + tag, 'CGHAT');
    const fit = Math.min(1, (room - sub) / at.width);
    if (fit < 1) at = hand(tag + ' AT ' + place, sub * 1.25 * fit, 'at' + place + tag, 'CGHAT');
    small += group(many(at, '#C9A961', sw * 0.95), `translate(${r1(left + sub * 0.4)} ${r1(y)}) rotate(-1.5)`);
    y += sub * 2.1;
  }
  if (who) small += group(many(hand('SHOT BY ' + who, sub * 0.95, 'by' + who), '#F2EEE6', sw * 0.6), `translate(${r1(left + sub * 0.6)} ${r1(y)}) rotate(-1)`);
  const shade = Math.round(Math.min(h * 0.44, size * 6 + sub * 8));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A0A0A" stop-opacity="0"/><stop offset="1" stop-color="#0A0A0A" stop-opacity="0.84"/></linearGradient></defs>` +
    `<rect x="0" y="${h - shade}" width="${w}" height="${shade}" fill="url(#s)"/>` +
    group(many(boxed, '#0A0A0A', sw * 3.2) + many(boxed, '#C9A961', sw * 1.45) + `<g transform="translate(${r1(-cs * 0.25)} ${r1(-cs * 0.1)})">${one(box, '#C9A961', sw * 0.8)}</g>`, boxTf) +
    group(many(start, '#F2EEE6', sw * 0.8) + one(strike, '#D2372B', sw * 1.1), startTf) +
    group(one(line.d, '#F2EEE6', sw * (person ? 1.6 : 1.3)) + one(under, '#C9A961', sw), `translate(${r1(left)} ${r1(baseY)}) rotate(-2)`) +
    (dl ? group(many(dl, '#C9A961', sw * 0.85), `translate(${r1(pad + ds * 0.2)} ${r1(h - pad - ds * 0.4)}) rotate(-90)`) : '') +
    small +
    `</svg>`
  );
}

// ---- The select: a photographer's own marks ----
// A strip under the photo like the edge of a film negative (frame number, venue, date, credit),
// and one red grease-pencil circle round the frame number: this frame was chosen.
// Nothing is drawn over the people in the photo.

// Clean edge print, the way film stock is marked: no wobble, even spacing.
function edgePrint(text, x, y, size) {
  const u = size / 6;
  let cx = x;
  let d = '';
  for (const ch of scrawlable(text, 48)) {
    if (ch !== ' ') {
      for (const stroke of GLYPHS[ch] || []) stroke.forEach(([gx, gy], i) => (d += (i ? 'L' : 'M') + r1(cx + gx * u) + ' ' + r1(y + gy * u)));
    }
    cx += u * (ch === ' ' ? 4 : 6.4);
  }
  return { d, width: cx - x };
}

// A waxy loop drawn fast round something, a turn and a bit, never closing where it started.
function greaseLoop(cx, cy, rx, ry, rand) {
  let d = '';
  const steps = 40;
  const a0 = 2.2 + rand() * 0.6;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = a0 + t * Math.PI * 2.5;
    const grow = 1 + t * 0.14 + (rand() - 0.5) * 0.07;
    d += (i ? 'L' : 'M') + r1(cx + Math.cos(a) * rx * grow) + ' ' + r1(cy + Math.sin(a) * ry * grow - t * ry * 0.18);
  }
  return d;
}

export function stripHeight(w) {
  return Math.round(w * 0.092);
}

// SVG the size of the photo plus its strip. Place the photo at the top and this over the whole thing.
export function selectSvg(w, photoH, { venue = '', date = '', frame = '', by = '' } = {}) {
  const sh = stripHeight(w);
  const H = photoH + sh;
  const name = scrawlable(venue) || 'MUSE';
  const rand = rng('select' + name + date + frame);
  const pad = Math.round(w * 0.045);
  const amber = '#E0A93B';
  const cream = '#F2EEE6';
  const red = '#D2372B';
  const ts = sh * 0.3;
  const ty = photoH + sh * 0.2;
  const fr = scrawlable(frame, 4) || '1A';
  const fp = edgePrint(fr, pad + ts * 1.1, ty, ts * 1.25);
  const tri = `M${r1(pad)} ${r1(ty + ts * 0.15)}L${r1(pad + ts * 0.75)} ${r1(ty + ts * 0.62)}L${r1(pad)} ${r1(ty + ts * 1.1)}Z`;
  const tx = pad + ts * 1.1 + fp.width + ts * 2.2;
  const mw = w * 0.13;
  const msc = mw / WORDMARK_W;
  const room = w - tx - pad - mw - ts * 2;
  let label = name + (date ? '  ' + date : '');
  let lp = edgePrint(label, tx, ty + ts * 0.12, ts);
  let lsz = ts;
  if (lp.width > room) {
    lsz = ts * (room / lp.width);
    lp = edgePrint(label, tx, ty + ts * 0.12 + (ts - lsz) / 2, lsz);
  }
  const who = scrawlable(by, 6);
  const cp = who ? edgePrint('SHOT BY ' + who, tx, ty + ts * 1.55, ts * 0.52) : { d: '' };
  const sw = Math.max(1.6, w * 0.0026);
  const gw = Math.max(5, w * 0.0105);
  const loopCx = pad + ts * 1.1 + fp.width / 2 - ts * 0.2;
  const loopCy = ty + ts * 0.62;
  const loop = greaseLoop(loopCx, loopCy, fp.width * 0.78 + ts * 0.7, sh * 0.5, rand);
  // one quick tick beside the loop, running up into the corner of the photo
  const tk = `M${r1(loopCx + fp.width * 1.3)} ${r1(photoH - sh * 0.1)}L${r1(loopCx + fp.width * 1.3 + sh * 0.2)} ${r1(photoH + sh * 0.12)}L${r1(loopCx + fp.width * 1.3 + sh * 0.75)} ${r1(photoH - sh * 0.62)}`;
  const line = (d, color, width, extra = '') => (d ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="${r1(width)}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>` : '');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}">` +
    `<rect x="0" y="${photoH}" width="${w}" height="${sh}" fill="#0A0A0A"/>` +
    `<rect x="0" y="${photoH}" width="${w}" height="${Math.max(1, Math.round(w * 0.0012))}" fill="${amber}" fill-opacity="0.35"/>` +
    `<path d="${tri}" fill="${amber}"/>` +
    line(fp.d, amber, sw * 1.5) +
    line(lp.d, amber, sw * (lsz / ts)) +
    line(cp.d, cream, sw * 0.7, 'stroke-opacity="0.75"') +
    `<path transform="translate(${r1(w - pad - mw)} ${r1(photoH + (sh - WORDMARK_H * msc) / 2)}) scale(${msc})" d="${WORDMARK_PATH}" fill="${cream}" fill-opacity="0.85"/>` +
    line(loop, red, gw, 'stroke-opacity="0.9"') +
    line(loop, red, gw * 0.45, 'stroke-opacity="0.55" transform="translate(' + r1(gw * 0.35) + ' ' + r1(-gw * 0.3) + ')"') +
    line(tk, red, gw * 0.85, 'stroke-opacity="0.9"') +
    `</svg>`
  );
}

// ---- Art on the photo: a different drawing for every photo ----
// Each style is drawn from the photo's own seed, so no two photos get the same lines.
// Everything keeps to the edges and corners; the middle of the photo is left alone.

const LOUD = ['#1F4FD8', '#F4C20D', '#E94E9C', '#1E9E62', '#F26A1B', '#D2372B', '#F2EEE6', '#C9A961'];

// A smooth line through points (rounded corners, like a marker that never lifts).
function flow(pts) {
  if (pts.length < 2) return '';
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += `Q${r1(pts[i][0])} ${r1(pts[i][1])} ${r1(mx)} ${r1(my)}`;
  }
  const l = pts[pts.length - 1];
  return d + `L${r1(l[0])} ${r1(l[1])}`;
}

// A point on the frame of the photo, t from 0 to 1 going round, pulled in by `inset`.
function onFrame(w, h, t, inset) {
  const W = w - inset * 2, H = h - inset * 2, per = 2 * (W + H);
  let s = (((t % 1) + 1) % 1) * per;
  if (s < W) return [inset + s, inset, 0, 1];
  s -= W;
  if (s < H) return [w - inset, inset + s, -1, 0];
  s -= H;
  if (s < W) return [w - inset - s, h - inset, 0, -1];
  s -= W;
  return [inset, h - inset - s, 1, 0];
}

const stroke = (d, color, width, extra = '') => (d ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="${r1(width)}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>` : '');

// Thick squiggles that wander round the edge of the frame, loop, and leave.
function edgeLines(w, h, rand, base, avoid) {
  const band = base * 0.11;
  const count = 3 + Math.floor(rand() * 2);
  const colors = LOUD.slice().sort(() => rand() - 0.5);
  let out = '';
  let t0 = rand();
  for (let k = 0; k < count; k++) {
    const span = 0.16 + rand() * 0.2;
    const steps = 26;
    const f1 = 2 + rand() * 4, f2 = 5 + rand() * 6, ph = rand() * 6.3, loopAt = Math.floor(6 + rand() * 14);
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = t0 + (i / steps) * span;
      const [x, y, nx, ny] = onFrame(w, h, t, band * 0.55);
      const off = (Math.sin(i / steps * f1 * 3.14 + ph) * 0.55 + Math.sin(i / steps * f2 * 3.14) * 0.3 + (rand() - 0.5) * 0.25) * band;
      let px = x + nx * off, py = y + ny * off;
      if (avoid && px < avoid.x1 && py > avoid.y0) continue; // keep clear of the signature
      pts.push([px, py]);
      if (i === loopAt) { // a quick loop, the way a hand doubles back
        const r = band * (0.35 + rand() * 0.3);
        for (let a = 0; a <= 6; a++) pts.push([px + Math.cos(a) * r * (nx ? 1 : 0.9) + nx * r, py + Math.sin(a) * r + ny * r]);
      }
    }
    const wd = base * (0.012 + rand() * 0.022);
    out += stroke(flow(pts), colors[k % colors.length], wd);
    if (rand() < 0.6 && pts.length > 8) { // a few dashes beside it
      const p = pts[Math.floor(pts.length * 0.3)];
      for (let j = 0; j < 3; j++) out += stroke(`M${r1(p[0] + j * wd * 2.2)} ${r1(p[1] + band * 0.5)}l${r1(wd * 0.6)} ${r1(wd * 2.4)}`, colors[(k + 3) % colors.length], wd * 0.55);
    }
    t0 += span + 0.06 + rand() * 0.14;
  }
  return out;
}

// An abstract face hidden in a corner: one wandering outline, two eyes that do not match,
// a nose and a mouth. Loose loops and thick color, never the same twice.
function hiddenFace(cx, cy, r, rand) {
  const cs = LOUD.slice(0, 6).sort(() => rand() - 0.5);
  const wd = r * 0.085;
  const head = [];
  const turns = 1.12 + rand() * 0.2, a0 = rand() * 6.3, sq = 0.78 + rand() * 0.3;
  for (let i = 0; i <= 30; i++) {
    const a = a0 + (i / 30) * 6.283 * turns;
    const rr = r * (1 + Math.sin(a * 3 + a0) * 0.07 + (rand() - 0.5) * 0.07 + (i / 30) * 0.1);
    head.push([cx + Math.cos(a) * rr * sq, cy + Math.sin(a) * rr]);
  }
  const ex = r * 0.36, ey = -r * 0.18;
  const spiral = [];
  for (let i = 0; i <= 18; i++) { const a = i * 0.75; spiral.push([cx - ex + Math.cos(a) * r * 0.012 * i, cy + ey + Math.sin(a) * r * 0.012 * i]); }
  const eye2 = rand() < 0.5
    ? `M${r1(cx + ex - r * 0.14)} ${r1(cy + ey - r * 0.12)}l${r1(r * 0.28)} ${r1(r * 0.24)}M${r1(cx + ex + r * 0.14)} ${r1(cy + ey - r * 0.12)}l${r1(-r * 0.28)} ${r1(r * 0.24)}`
    : flow([[cx + ex - r * 0.2, cy + ey], [cx + ex, cy + ey - r * 0.16], [cx + ex + r * 0.2, cy + ey], [cx + ex, cy + ey + r * 0.14], [cx + ex - r * 0.16, cy + ey + r * 0.02]]);
  const nose = flow([[cx + r * 0.02, cy - r * 0.3], [cx - r * 0.06 + (rand() - 0.5) * r * 0.1, cy + r * 0.05], [cx - r * 0.16, cy + r * 0.2], [cx + r * 0.1, cy + r * 0.22]]);
  const mouth = [];
  for (let i = 0; i <= 6; i++) mouth.push([cx - r * 0.4 + i * r * 0.13, cy + r * 0.52 + (i % 2 ? -1 : 1) * r * 0.05 * (0.5 + rand()) + Math.sin(i / 6 * 3.14) * r * 0.08]);
  return (
    stroke(flow(head), cs[0], wd * 1.5) +
    stroke(flow(spiral), cs[1], wd) +
    stroke(eye2, cs[2], wd) +
    stroke(nose, cs[3], wd * 0.9) +
    stroke(flow(mouth), cs[4], wd * 1.1)
  );
}

// A short signature for the art styles: name, then venue and date, bottom left.
function miniSign(w, h, base, { name, place, date, by }) {
  const pad = base * 0.05, sw = Math.max(2.5, base * 0.0058);
  let size = base * 0.06;
  const pw = scrawl(name, 0, 0, size, name, 1).width;
  if (pw > w * 0.6) size *= (w * 0.6) / pw;
  const line = scrawl(name, 0, 0, size, name, 1);
  const sub = base * 0.024;
  const y = h - pad - size * 1.2 - sub * 2.6;
  const info = hand(place + (date ? '  ' + date : '') + (by ? '  BY ' + by : ''), sub, 'mini' + place + date);
  const g = (inner, tf) => `<g transform="${tf}" fill="none" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;
  return {
    svg:
      g(`<path d="${line.d}" stroke="#0A0A0A" stroke-width="${r1(sw * 3.4)}" stroke-opacity="0.55"/><path d="${line.d}" stroke="#F2EEE6" stroke-width="${r1(sw * 1.5)}"/>`, `translate(${r1(pad)} ${r1(y)}) rotate(-2)`) +
      g(info.paths.map((p) => `<path d="${p.d}" stroke="#0A0A0A" stroke-width="${r1(sw * 2.6)}" stroke-opacity="0.5"/>`).join('') + info.paths.map((p) => `<path d="${p.d}" stroke="#C9A961" stroke-width="${r1(sw * 0.85 * p.k)}"/>`).join(''), `translate(${r1(pad + sub * 0.3)} ${r1(y + size * 1.45)}) rotate(-1)`),
    box: { x1: pad + Math.max(line.width, info.width) + base * 0.04, y0: y - size * 0.5 },
  };
}

// The night written down the side like notes: real facts from this photo, some struck, one boxed.
function nightNotes(w, h, base, rand, lines) {
  const pad = base * 0.05, sw = Math.max(2.5, base * 0.0058);
  const size = base * 0.036;
  const rows = lines.filter(Boolean).slice(0, 6);
  let y = h - pad - rows.length * size * 1.75;
  const struck = Math.floor(rand() * Math.max(1, rows.length - 1));
  const boxed = (struck + 1 + Math.floor(rand() * (rows.length - 1))) % rows.length;
  let out = '';
  rows.forEach((text, i) => {
    const big = i === boxed ? 1.35 : 1;
    const hd = hand(text, size * big, 'note' + text + i);
    const x = pad + (rand() - 0.3) * size * 1.2 + (i === boxed ? size * 0.5 : 0);
    const color = i === boxed ? '#C9A961' : '#F2EEE6';
    const tf = `translate(${r1(x)} ${r1(y)}) rotate(${r1((rand() - 0.5) * 5)})`;
    let inner = hd.paths.map((p) => `<path d="${p.d}" stroke="#0A0A0A" stroke-width="${r1(sw * 3)}" stroke-opacity="0.5"/>`).join('') + hd.paths.map((p) => `<path d="${p.d}" stroke="${color}" stroke-width="${r1(sw * big * p.k)}"/>`).join('');
    if (i === struck) inner += `<path d="${slash(-size * 0.3, size * 0.5, hd.width + size * 0.2, size * 0.42, rand, size * 0.12)}" stroke="#D2372B" stroke-width="${r1(sw * 1.2)}"/>`;
    if (i === boxed) inner += `<g transform="translate(${r1(-size * 0.4)} ${r1(-size * 0.2)})"><path d="${slapBox(hd.width + size * 0.7, size * big * 1.35, rand)}" stroke="#C9A961" stroke-width="${r1(sw * 0.8)}"/></g>`;
    out += `<g transform="${tf}" fill="none" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;
    y += size * (i === boxed ? 2.3 : 1.75);
  });
  return out;
}

export const ART_STYLES = ['signed', 'lines', 'face', 'notes', 'clean'];

// One piece of art for one photo. `seed` is the photo's own id, so every photo comes out different.
export function artSvg(w, h, style, { seed = '', venue = '', date = '', by = '', guest = '', no = '', word = 'CAUGHT', time = '' } = {}) {
  if (style === 'signed') return rawStampSvg(w, h, { venue, date, by, guest, no, word });
  const open = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`;
  if (style === 'clean') return open + `</svg>`;
  const place = scrawlable(venue) || 'MUSE';
  const name = scrawlable(guest, 14) || place;
  const tag = scrawlable(word, 10) || 'CAUGHT';
  const base = Math.min(w, h * 0.8);
  const rand = rng(style + seed + name + date);
  const shadeH = Math.round(h * 0.3);
  const shade = `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A0A0A" stop-opacity="0"/><stop offset="1" stop-color="#0A0A0A" stop-opacity="0.7"/></linearGradient></defs><rect x="0" y="${h - shadeH}" width="${w}" height="${shadeH}" fill="url(#s)"/>`;
  if (style === 'notes') {
    const rows = [name, tag, place, date, no ? 'NO. ' + scrawlable(no, 4) : '', time, by ? 'SHOT BY ' + scrawlable(by, 6) : ''];
    return open + shade + nightNotes(w, h, base, rand, rows) + `</svg>`;
  }
  const sign = miniSign(w, h, base, { name, place: name === place ? tag : tag + ' AT ' + place, date, by: scrawlable(by, 6) });
  if (style === 'face') {
    const r = base * 0.13;
    const right = rand() < 0.75;
    const cx = right ? w - r * 1.5 : r * 1.5;
    const cy = r * 1.55 + rand() * r * 0.4;
    return open + shade + hiddenFace(cx, cy, r, rand) + edgeLines(w, h * 0.5, rng('fl' + seed), base * 0.6, null) + sign.svg + `</svg>`;
  }
  return open + shade + edgeLines(w, h, rand, base, sign.box) + sign.svg + `</svg>`;
}

// ---- Paint: the grown-up version ----
// Fewer marks, a held-back palette, flat blocks of paint with lettering on top, straight scratches,
// tallies, an arrow, and a face hidden in the line down the edge. Every stroke is roughened and
// dragged dry so it reads as oilstick and paint, not a smooth digital line.

const PALETTES = [
  { block: '#8E1B16', on: '#F2EEE6', second: '#F2EEE6', mark: '#C9A961' }, // oxblood
  { block: '#C9A961', on: '#0A0A0A', second: '#0A0A0A', mark: '#F2EEE6' }, // ochre
  { block: '#1B3FA6', on: '#F2EEE6', second: '#F2EEE6', mark: '#C9A961' }, // cobalt
  { block: '#F2EEE6', on: '#0A0A0A', second: '#D2372B', mark: '#C9A961' }, // bone
];

function roughFilters(seed, base) {
  const n = 1 + (seed % 90);
  return (
    `<filter id="rough" x="-8%" y="-8%" width="116%" height="116%" filterUnits="objectBoundingBox">` +
    `<feTurbulence type="fractalNoise" baseFrequency="${r1(22 / base) / 10}" numOctaves="2" seed="${n}" result="n"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="n" scale="${r1(base * 0.012)}" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
    `<feTurbulence type="fractalNoise" baseFrequency="${r1(900 / base) / 100} ${r1(60 / base) / 100}" numOctaves="2" seed="${n + 7}" result="s"/>` +
    `<feColorMatrix in="s" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  4.4 0 0 0 -1.25" result="m"/>` +
    `<feComposite in="d" in2="m" operator="in"/></filter>` +
    `<filter id="edge" x="-8%" y="-8%" width="116%" height="116%"><feTurbulence type="fractalNoise" baseFrequency="${r1(30 / base) / 10}" numOctaves="2" seed="${n + 3}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${r1(base * 0.007)}" xChannelSelector="R" yChannelSelector="G"/></filter>`
  );
}

// A flat patch of paint: four corners that are never square, with a bump on each side.
function patch(x, y, w, h, rand) {
  const j = (k) => (rand() - 0.5) * h * k;
  const p = [
    [x + j(0.3), y + j(0.3)], [x + w * 0.5 + j(0.4), y + j(0.18)], [x + w + j(0.3), y + j(0.3)],
    [x + w + j(0.2), y + h * 0.5 + j(0.3)], [x + w + j(0.3), y + h + j(0.3)],
    [x + w * 0.45 + j(0.4), y + h + j(0.2)], [x + j(0.3), y + h + j(0.3)], [x + j(0.2), y + h * 0.5 + j(0.3)],
  ];
  return 'M' + p.map((q) => r1(q[0]) + ' ' + r1(q[1])).join('L') + 'Z';
}

// A long scratch: nearly straight, drawn once hard and once light.
function scratch(x1, y1, x2, y2, rand, wob) {
  const pts = [];
  for (let i = 0; i <= 5; i++) pts.push([x1 + (x2 - x1) * (i / 5) + (rand() - 0.5) * wob, y1 + (y2 - y1) * (i / 5) + (rand() - 0.5) * wob]);
  return 'M' + pts.map((q) => r1(q[0]) + ' ' + r1(q[1])).join('L');
}

// One line down the edge of the photo that turns into a face in profile part of the way down.
const PROFILE = [[0, 0], [0.4, 0.5], [0.28, 1.05], [0.34, 1.35], [1.0, 2.25], [0.52, 2.5], [0.58, 2.72], [0.84, 2.98], [0.5, 3.18], [0.8, 3.44], [0.46, 3.74], [0.72, 4.25], [0.2, 4.8], [0.05, 5.5]];
function profileLine(x, top, bottom, u, at, rand, flip) {
  const s = flip ? -1 : 1;
  const pts = [[x + (rand() - 0.5) * u * 0.3, top]];
  for (const [px, py] of PROFILE) pts.push([x + s * (px + (rand() - 0.5) * 0.09) * u, at + (py + (rand() - 0.5) * 0.07) * u]);
  pts.push([x + (rand() - 0.5) * u * 0.4, bottom]);
  const eye = `M${r1(x - s * u * 0.62)} ${r1(at + u * 1.38)}l${r1(s * u * 0.5)} ${r1(-u * 0.1)}l${r1(-s * u * 0.2)} ${r1(u * 0.2)}`;
  return { line: 'M' + pts.map((q) => r1(q[0]) + ' ' + r1(q[1])).join('L'), eye };
}

export function paintSvg(w, h, { seed = '', venue = '', date = '', by = '', guest = '', no = '', word = 'CAUGHT' } = {}) {
  const place = scrawlable(venue) || 'MUSE';
  const name = scrawlable(guest, 14) || place;
  const tag = scrawlable(word, 10) || 'CAUGHT';
  const rand = rng('paint' + seed + name + date);
  const base = Math.min(w, h * 0.8);
  const pal = PALETTES[Math.floor(rand() * PALETTES.length)];
  const ink = '#0A0A0A', bone = '#F2EEE6';
  const pad = base * 0.05;
  const sw = Math.max(2.5, base * 0.006);
  const seedN = Math.floor(rand() * 1000);
  const pen = (d, color, width, f = 'rough') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${r1(width)}" stroke-linecap="square" stroke-linejoin="miter" filter="url(#${f})"/>`;

  // the name on its block of paint
  let size = base * 0.078;
  const maxW = w - pad * 2 - base * 0.1;
  const pw = scrawl(name, 0, 0, size, name, 0.55).width;
  if (pw > maxW) size *= maxW / pw;
  const nm = scrawl(name, 0, 0, size, name, 0.55);
  const sub = base * 0.027;
  const bx = pad + base * 0.07, by0 = h - pad - size * 1.75 - sub * 4.6;
  const blockW = nm.width + size * 0.75, blockH = size * 1.6;
  const nameG =
    `<g transform="translate(${r1(bx)} ${r1(by0)}) rotate(-2.5)">` +
    `<path d="${patch(-size * 0.4, -size * 0.3, blockW, blockH, rand)}" fill="${pal.block}" filter="url(#rough)"/>` +
    `<path d="${nm.d}" fill="none" stroke="${pal.on}" stroke-width="${r1(sw * 2.1)}" stroke-linecap="square" stroke-linejoin="miter" filter="url(#edge)"/>` +
    `</g>`;

  // the word, said twice, the first one struck
  const ts = sub * 1.5;
  const t1 = scrawl(tag, 0, 0, ts, tag + '1', 0.7), t2 = scrawl(tag, 0, 0, ts, tag + '2', 0.5);
  const ty = by0 - ts * 2.3;
  const tagG =
    `<g transform="translate(${r1(bx - size * 0.2)} ${r1(ty)}) rotate(-3)">` +
    pen(t1.d, bone, sw * 1.2, 'edge') + pen(scratch(-ts * 0.3, ts * 0.5, t1.width + ts * 0.1, ts * 0.42, rand, ts * 0.08), '#D2372B', sw * 1.5) +
    `<g transform="translate(${r1(t1.width + ts * 0.9)} ${r1(ts * 0.1)})">` + pen(t2.d, bone, sw * 1.5, 'edge') + `</g></g>`;

  // an arrow from the word up toward the person
  const ax = bx + t1.width + t2.width + ts * 2.2, ay = ty + ts * 0.2;
  const alen = base * (0.09 + rand() * 0.05);
  const ex = ax + alen * 0.8, ey = ay - alen;
  const arrow = pen(`M${r1(ax)} ${r1(ay)}L${r1(ax + alen * 0.25)} ${r1(ay - alen * 0.1)}L${r1(ex)} ${r1(ey)}M${r1(ex - alen * 0.3)} ${r1(ey + alen * 0.05)}L${r1(ex)} ${r1(ey)}L${r1(ex - alen * 0.02)} ${r1(ey + alen * 0.32)}`, pal.mark, sw * 1.4);

  // where and when, steady enough to read, with the credit
  let y = by0 + blockH + sub * 0.9;
  let info = scrawl(place + '  ' + date, 0, 0, sub * 1.15, place + date, 0.25);
  const fit = Math.min(1, (w - bx - pad) / info.width);
  if (fit < 1) info = scrawl(place + '  ' + date, 0, 0, sub * 1.15 * fit, place + date, 0.25);
  const who = scrawlable(by, 6);
  const cr = who ? scrawl('SHOT BY ' + who, 0, 0, sub * 0.85, 'by' + who, 0.25) : { d: '' };
  const infoG =
    `<g transform="translate(${r1(bx - size * 0.3)} ${r1(y)}) rotate(-1.5)" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${info.d}" stroke="${bone}" stroke-width="${r1(sw * 1.05)}"/>` +
    (cr.d ? `<path transform="translate(0 ${r1(sub * 2.1)})" d="${cr.d}" stroke="${pal.mark}" stroke-width="${r1(sw * 0.8)}"/>` : '') +
    `</g>`;

  // their number on a small second block, with tally strokes beside it
  let numG = '';
  if (no) {
    const ns = base * 0.04;
    const nt = scrawl('NO. ' + scrawlable(no, 4), 0, 0, ns, 'no' + no, 0.5);
    const nx = w - pad - nt.width - ns * 0.6, ny = by0 - ns * 0.4 - rand() * ns;
    let tally = '';
    const count = Math.min(5, 1 + (parseInt(no, 10) || 1) % 5);
    for (let i = 0; i < count; i++) tally += scratch(nt.width * 0.1 + i * ns * 0.42, ns * 1.9, nt.width * 0.1 + i * ns * 0.42 + ns * 0.08, ns * 2.9, rand, ns * 0.05);
    numG =
      `<g transform="translate(${r1(nx)} ${r1(ny)}) rotate(3)">` +
      `<path d="${patch(-ns * 0.35, -ns * 0.3, nt.width + ns * 0.7, ns * 1.6, rand)}" fill="${pal.second === ink ? bone : pal.second === '#D2372B' ? '#D2372B' : bone}" filter="url(#rough)"/>` +
      `<path d="${nt.d}" fill="none" stroke="${ink}" stroke-width="${r1(sw * 1.6)}" stroke-linecap="square" filter="url(#edge)"/>` +
      pen(tally, bone, sw * 1.3) +
      `</g>`;
  }

  // the edge: one line down the side that becomes a face, a scratch across the top, a hatch in a corner
  const u = base * 0.07;
  const flip = rand() < 0.5;
  const px = flip ? w - pad * 0.7 - u * 0.75 : pad * 0.7 + u * 0.75;
  const at = h * (0.12 + rand() * 0.2);
  const prof = profileLine(px, pad * 0.6, Math.min(h * 0.62, ty - ts), u, at, rand, flip);
  const topY = pad * 0.75;
  const edges =
    pen(prof.line, ink, sw * 4.6, 'edge') + pen(prof.line, bone, sw * 2.3, 'edge') + pen(prof.eye, pal.mark, sw * 2.2, 'edge') +
    pen(scratch(flip ? pad : w * 0.35, topY, flip ? w * 0.6 : w - pad, topY + (rand() - 0.5) * pad * 0.5, rand, base * 0.004), pal.mark, sw * 1.3) +
    pen(scratch(flip ? pad * 1.4 : w * 0.42, topY + sw * 4, flip ? w * 0.45 : w - pad * 1.6, topY + sw * 4.5, rand, base * 0.004), bone, sw * 0.7);
  let hatch = '';
  const hx = flip ? pad * 1.1 : w - pad * 1.1 - u * 2.4, hy = topY + u * 0.9;
  for (let i = 0; i < 6; i++) hatch += scratch(hx + i * u * 0.42, hy + u * 1.3, hx + i * u * 0.42 + u * 0.7, hy, rand, u * 0.05);
  const shadeH = Math.round(h * 0.42);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<defs>${roughFilters(seedN, base)}<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A0A0A" stop-opacity="0"/><stop offset="1" stop-color="#0A0A0A" stop-opacity="0.78"/></linearGradient></defs>` +
    `<rect x="0" y="${h - shadeH}" width="${w}" height="${shadeH}" fill="url(#s)"/>` +
    edges + pen(hatch, pal.block === bone ? pal.mark : pal.block, sw * 1.2) +
    arrow + tagG + nameG + numG + infoG +
    `</svg>`
  );
}

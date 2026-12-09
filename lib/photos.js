import sharp from 'sharp';
import { stampSvg, scrawl, scrawlable } from './stamp.js';
import { WORDMARK_PATH, WORDMARK_W, WORDMARK_H } from './wordmark.js';

// Everything that happens to a photo the moment it is uploaded:
// a watermarked preview, a clean display copy, a quality score and a fingerprint
// used to spot near-duplicates.

function tileSvg(w, h) {
  const tw = Math.round(w * 0.34);
  const scale = (tw * 0.5) / WORDMARK_W;
  const th = Math.round(tw * 0.62);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">` +
      `<defs><pattern id="p" width="${tw}" height="${th}" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">` +
      `<path transform="translate(${tw * 0.25} ${th * 0.4}) scale(${scale})" d="${WORDMARK_PATH}" fill="#F2EEE6" fill-opacity="0.2"/>` +
      `<rect x="0" y="${th - 1}" width="${tw}" height="1" fill="#C9A961" fill-opacity="0.12"/>` +
      `</pattern></defs><rect width="100%" height="100%" fill="url(#p)"/></svg>`
  );
}

function cornerSvg(w, h, lift = 0) {
  const mw = Math.round(w * 0.16);
  const scale = mw / WORDMARK_W;
  const mh = WORDMARK_H * scale;
  const pad = Math.round(w * 0.035);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">` +
      `<path transform="translate(${Math.round((w - mw) / 2)} ${h - mh - pad - lift}) scale(${scale})" d="${WORDMARK_PATH}" fill="#F2EEE6" fill-opacity="0.75"/></svg>`
  );
}

async function logoLayer(logo, w, h = w) {
  if (!logo) return null;
  try {
    const lw = Math.round(w * 0.34);
    const input = await sharp(logo).resize({ width: lw, height: Math.round(h * 0.12), fit: 'inside', withoutEnlargement: false }).ensureAlpha().png().toBuffer();
    return input;
  } catch {
    return null;
  }
}

export function hamming(a, b) {
  if (!a || !b || a.length !== b.length) return 64;
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}

async function fingerprint(base) {
  const raw = await base.clone().resize(9, 8, { fit: 'fill' }).greyscale().raw().toBuffer();
  let bits = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += raw[y * 9 + x] > raw[y * 9 + x + 1] ? '1' : '0';
  let hex = '';
  for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

async function quality(base) {
  const { data, info } = await base.clone().resize(480, 480, { fit: 'inside' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i];
  const brightness = sum / data.length;
  // Variance of the Laplacian: high when edges are crisp, low when the frame is soft.
  let n = 0, m = 0, m2 = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = data[i - 1] + data[i + 1] + data[i - w] + data[i + w] - 4 * data[i];
      n++;
      m += v;
      m2 += v * v;
    }
  }
  const mean = m / n;
  const sharpness = Math.sqrt(Math.max(0, m2 / n - mean * mean));
  const flags = [];
  if (sharpness < 4) flags.push('soft');
  if (brightness < 22) flags.push('dark');
  if (brightness > 232) flags.push('bright');
  // One number to rank by: sharp and reasonably exposed wins.
  const exposure = 1 - Math.min(1, Math.abs(brightness - 105) / 150);
  const score = Math.round(Math.min(sharpness, 60) * (0.6 + 0.4 * exposure) * 100) / 100;
  return { score, flags };
}

// ---- Watermarks the photographer can choose ----
export const WATERMARKS = [
  { id: 'tiled', name: 'Tiled', note: 'MUSE repeated across the whole frame. Hardest to crop out.' },
  { id: 'band', name: 'Band', note: 'One dark band across the middle with the venue name.' },
  { id: 'film', name: 'Film strip', note: 'Film edges top and bottom, a quiet mark in the centre.' },
  { id: 'center', name: 'Centre mark', note: 'One large mark in the middle. Cleanest look, easiest to crop.' },
];
export const watermarkId = (v) => (WATERMARKS.some((x) => x.id === v) ? v : 'center');

const r1 = (n) => Math.round(n * 10) / 10;
function words(text, x, y, size, color, weight, opacity = 1) {
  const t = scrawl(text, x, y, size, text, 0);
  return { svg: `<path d="${t.d}" fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${r1(weight)}" stroke-linecap="round" stroke-linejoin="round"/>`, width: t.width };
}
function wordmark(cx, cy, width, opacity, color = '#F2EEE6') {
  const sc = width / WORDMARK_W;
  return `<path transform="translate(${r1(cx - width / 2)} ${r1(cy - (WORDMARK_H * sc) / 2)}) scale(${sc})" d="${WORDMARK_PATH}" fill="${color}" fill-opacity="${opacity}"/>`;
}

function markSvg(style, w, h, venue) {
  const open = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">`;
  const name = scrawlable(venue) || 'MUSE';
  if (style === 'band') {
    const bh = Math.round(h * 0.13);
    const size = bh * 0.3;
    let row = '';
    const label = `PREVIEW  ·  ${name}  ·  MUSE  ·  `;
    const one = scrawl(label, 0, 0, size, label, 0).width;
    for (let x = -one; x < w * 1.6; x += one) row += words(label, x, -size / 2, size, '#F2EEE6', Math.max(1.5, size * 0.11), 0.85).svg;
    return Buffer.from(open + `<g transform="translate(${w / 2} ${h / 2}) rotate(-12) translate(${-w * 0.8} 0)"><rect x="0" y="${-bh / 2}" width="${w * 1.6}" height="${bh}" fill="#0A0A0A" fill-opacity="0.62"/><rect x="0" y="${-bh / 2}" width="${w * 1.6}" height="2" fill="#C9A961" fill-opacity="0.7"/><rect x="0" y="${bh / 2 - 2}" width="${w * 1.6}" height="2" fill="#C9A961" fill-opacity="0.7"/>${row}</g></svg>`);
  }
  if (style === 'film') {
    const fh = Math.round(h * 0.075);
    const holeW = fh * 0.34, holeH = fh * 0.42;
    let holes = '';
    for (let x = fh * 0.4; x < w; x += fh * 0.75) {
      holes += `<rect x="${r1(x)}" y="${r1(fh * 0.12)}" width="${r1(holeW)}" height="${r1(holeH * 0.6)}" rx="1.5" fill="#F2EEE6" fill-opacity="0.85"/>`;
      holes += `<rect x="${r1(x)}" y="${r1(h - fh * 0.12 - holeH * 0.6)}" width="${r1(holeW)}" height="${r1(holeH * 0.6)}" rx="1.5" fill="#F2EEE6" fill-opacity="0.85"/>`;
    }
    const size = fh * 0.26;
    const top = words(`MUSE PREVIEW  ${name}`, fh * 0.5, fh * 0.52, size, '#E0A93B', Math.max(1.4, size * 0.12));
    const bot = words(`NOT FOR PRINT  ·  ${name}`, fh * 0.5, h - fh * 0.52 - size, size, '#E0A93B', Math.max(1.4, size * 0.12));
    return Buffer.from(open + `<rect width="${w}" height="${fh}" fill="#0A0A0A" fill-opacity="0.9"/><rect y="${h - fh}" width="${w}" height="${fh}" fill="#0A0A0A" fill-opacity="0.9"/>${holes}${top.svg}${bot.svg}${wordmark(w / 2, h / 2, w * 0.42, 0.28)}</svg>`);
  }
  if (style === 'center') {
    const size = w * 0.026;
    const pv = words('PREVIEW', 0, 0, size, '#F2EEE6', Math.max(1.4, size * 0.12));
    const label = words('PREVIEW', w / 2 - pv.width / 2, h / 2 + w * 0.11, size, '#F2EEE6', Math.max(1.4, size * 0.12), 0.7);
    return Buffer.from(open + wordmark(w / 2, h / 2, w * 0.55, 0.36) + `<rect x="${r1(w * 0.3)}" y="${r1(h / 2 + w * 0.085)}" width="${r1(w * 0.4)}" height="1.5" fill="#C9A961" fill-opacity="0.8"/>` + label.svg + `</svg>`);
  }
  return tileSvg(w, h);
}

// The watermarked preview, made from the clean display copy. Used on upload and when the style changes.
export async function previewFrom(display, logo, { style = 'center', venue = '' } = {}) {
  const pv = await sharp(display).resize(1500, 1500, { fit: 'inside', withoutEnlargement: true }).toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = pv.info;
  const id = watermarkId(style);
  const mark = markSvg(id, w, h, venue);
  const layers = [{ input: Buffer.isBuffer(mark) ? mark : Buffer.from(mark), top: 0, left: 0 }];
  const lg = await logoLayer(logo, w, h);
  const pad = Math.round(w * 0.035);
  const lift = id === 'film' ? Math.round(h * 0.075) : 0;
  if (lg) {
    const lm = await sharp(lg).metadata();
    layers.push({ input: lg, left: Math.max(0, Math.round((w - lm.width) / 2)), top: Math.max(0, h - lm.height - pad - lift) });
  } else if (id !== 'center') {
    layers.push({ input: cornerSvg(w, h, lift), top: 0, left: 0 });
  }
  return sharp(pv.data).composite(layers).jpeg({ quality: 74 }).toBuffer();
}

export async function processPhoto(original, logo, opts = {}) {
  const base = sharp(original, { failOn: 'none' }).rotate();
  const raw = await sharp(original, { failOn: 'none' }).metadata();
  const turned = (raw.orientation || 1) >= 5;
  const meta = { width: turned ? raw.height : raw.width, height: turned ? raw.width : raw.height };
  const display = await base.clone().resize(2000, 2000, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 84 }).toBuffer();
  const preview = await previewFrom(display, logo, opts);
  const q = await quality(sharp(display));
  const phash = await fingerprint(sharp(display));
  return { preview, display, width: meta.width, height: meta.height, score: q.score, flags: q.flags, phash };
}

// The free Story-size copy: clean, signed with the venue and the night, with a quiet MUSE mark in the corner.
// This is the photo guests post, so the signature is the advert.
export async function storyCopy(displayBuffer, { venue = '', date = '' } = {}) {
  const s = await sharp(displayBuffer).resize(1080, 1920, { fit: 'inside', withoutEnlargement: true }).toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = s.info;
  return sharp(s.data)
    .composite([
      { input: Buffer.from(stampSvg(w, h, { venue, date })), top: 0, left: 0 },
      { input: cornerSvg(w, h), top: 0, left: 0 },
    ])
    .jpeg({ quality: 82 })
    .toBuffer();
}

// A guest's optional selfie, so the photographer can spot them. Re-encoded small, location data stripped.
export async function selfieCopy(buffer) {
  return sharp(buffer, { failOn: 'none' }).rotate().resize(480, 480, { fit: 'cover' }).jpeg({ quality: 78 }).toBuffer();
}

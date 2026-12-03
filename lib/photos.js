import sharp from 'sharp';
import { stampSvg } from './stamp.js';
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

function cornerSvg(w, h) {
  const mw = Math.round(w * 0.16);
  const scale = mw / WORDMARK_W;
  const mh = WORDMARK_H * scale;
  const pad = Math.round(w * 0.035);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">` +
      `<path transform="translate(${w - mw - pad} ${h - mh - pad}) scale(${scale})" d="${WORDMARK_PATH}" fill="#F2EEE6" fill-opacity="0.75"/></svg>`
  );
}

async function logoLayer(logo, w) {
  if (!logo) return null;
  try {
    const lw = Math.round(w * 0.2);
    const input = await sharp(logo).resize({ width: lw, withoutEnlargement: false }).ensureAlpha().png().toBuffer();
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

export async function processPhoto(original, logo) {
  const base = sharp(original, { failOn: 'none' }).rotate();
  const raw = await sharp(original, { failOn: 'none' }).metadata();
  const turned = (raw.orientation || 1) >= 5;
  const meta = { width: turned ? raw.height : raw.width, height: turned ? raw.width : raw.height };
  const display = await base.clone().resize(2000, 2000, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 84 }).toBuffer();
  const pv = await sharp(display).resize(1500, 1500, { fit: 'inside', withoutEnlargement: true }).toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = pv.info;
  const layers = [{ input: tileSvg(w, h), top: 0, left: 0 }];
  const lg = await logoLayer(logo, w);
  if (lg) {
    const lm = await sharp(lg).metadata();
    const pad = Math.round(w * 0.035);
    layers.push({ input: lg, left: Math.max(0, w - lm.width - pad), top: Math.max(0, h - lm.height - pad) });
  } else {
    layers.push({ input: cornerSvg(w, h), top: 0, left: 0 });
  }
  const preview = await sharp(pv.data).composite(layers).jpeg({ quality: 74 }).toBuffer();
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

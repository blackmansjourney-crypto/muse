import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { processPhoto, storyCopy, selfieCopy, hamming } from '../../lib/photos.js';

// A made-up "photo": soft gradients with fine detail on top. No real people involved.
async function fake(w, h, seed = 1) {
  const raw = Buffer.alloc(w * h * 3);
  for (let p = 0; p < w * h; p++) {
    const x = p % w, y = (p / w) | 0;
    const v = (Math.sin((x * seed) / 37) + Math.cos((y * seed) / 53)) * 55 + 115 + ((x * 7 + y * 13 * seed) % 29);
    raw[p * 3] = v;
    raw[p * 3 + 1] = v * 0.9;
    raw[p * 3 + 2] = v * 0.8;
  }
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 92 }).toBuffer();
}
const size = async (buf) => {
  const m = await sharp(buf).metadata();
  return { w: m.width, h: m.height, format: m.format };
};

test('a photo becomes a watermarked preview and a clean display copy', async () => {
  const out = await processPhoto(await fake(3000, 4000), null);
  const pv = await size(out.preview);
  const dp = await size(out.display);
  assert.equal(pv.format, 'jpeg');
  assert.equal(dp.format, 'jpeg');
  assert.equal(pv.h, 1500);
  assert.equal(dp.h, 2000);
  assert.equal(out.width, 3000);
  assert.equal(out.height, 4000);
  assert.match(out.phash, /^[0-9a-f]{16}$/);
  assert.ok(out.score > 0);
});

test('the preview is actually different from the clean copy (watermark applied)', async () => {
  const out = await processPhoto(await fake(1600, 1200), null);
  const a = await sharp(out.preview).resize(200, 150, { fit: 'fill' }).greyscale().raw().toBuffer();
  const b = await sharp(out.display).resize(200, 150, { fit: 'fill' }).greyscale().raw().toBuffer();
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]);
  assert.ok(diff / a.length > 0.5, 'preview should carry a visible mark');
});

test('small photos are never blown up', async () => {
  const out = await processPhoto(await fake(800, 600), null);
  assert.deepEqual(await size(out.display).then((s) => [s.w, s.h]), [800, 600]);
  assert.deepEqual(await size(out.preview).then((s) => [s.w, s.h]), [800, 600]);
});

test('a venue logo can be stamped on the preview', async () => {
  const logo = await sharp({ create: { width: 300, height: 120, channels: 4, background: { r: 201, g: 169, b: 97, alpha: 1 } } }).png().toBuffer();
  const out = await processPhoto(await fake(1200, 1600), logo);
  assert.equal((await size(out.preview)).format, 'jpeg');
});

test('a broken logo does not stop the photo going out', async () => {
  const out = await processPhoto(await fake(1200, 1600), Buffer.from('not an image'));
  assert.ok(out.preview.length > 1000);
});

test('sideways phone photos report their upright size', async () => {
  const turned = await sharp(await fake(1600, 1200)).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const out = await processPhoto(turned, null);
  assert.equal(out.width, 1200);
  assert.equal(out.height, 1600);
  const dp = await size(out.display);
  assert.ok(dp.h > dp.w, 'display copy should be upright');
});

test('a blurry frame is flagged soft and scores lower than a sharp one', async () => {
  const sharpOne = await fake(1600, 1200);
  const blurry = await sharp(sharpOne).blur(14).jpeg().toBuffer();
  const a = await processPhoto(sharpOne, null);
  const b = await processPhoto(blurry, null);
  assert.ok(b.score < a.score);
  assert.ok(b.flags.includes('soft'));
  assert.ok(!a.flags.includes('soft'));
});

test('a very dark frame is flagged dark', async () => {
  const dark = await sharp(await fake(1600, 1200)).linear(0.08, 0).jpeg().toBuffer();
  const out = await processPhoto(dark, null);
  assert.ok(out.flags.includes('dark'));
});

test('a blown-out frame is flagged bright', async () => {
  const bright = await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 252, g: 252, b: 252 } } }).jpeg().toBuffer();
  const out = await processPhoto(bright, null);
  assert.ok(out.flags.includes('bright'));
});

test('the same shot saved twice is recognised as a near-duplicate', async () => {
  const one = await fake(1600, 1200);
  const again = await sharp(one).jpeg({ quality: 70 }).toBuffer();
  const a = await processPhoto(one, null);
  const b = await processPhoto(again, null);
  assert.ok(hamming(a.phash, b.phash) <= 5);
});

test('two different shots are not called duplicates', async () => {
  const a = await processPhoto(await fake(1600, 1200, 1), null);
  const b = await processPhoto(await sharp(await fake(1600, 1200, 1)).flop().rotate(90).jpeg().toBuffer(), null);
  assert.ok(hamming(a.phash, b.phash) > 5);
});

test('fingerprint comparison handles missing values safely', () => {
  assert.equal(hamming('ffffffffffffffff', 'ffffffffffffffff'), 0);
  assert.equal(hamming('0000000000000000', 'ffffffffffffffff'), 64);
  assert.equal(hamming(null, 'ffffffffffffffff'), 64);
  assert.equal(hamming('ff', 'ffffffffffffffff'), 64);
});

test('a file that is not a photo is refused', async () => {
  await assert.rejects(() => processPhoto(Buffer.from('this is a text file, not a photo'), null));
});

test('the free Story copy fits a phone Story and stays small', async () => {
  const out = await processPhoto(await fake(3000, 4000), null);
  const story = await storyCopy(out.display);
  const s = await size(story);
  assert.ok(s.w <= 1080 && s.h <= 1920);
  assert.equal(s.format, 'jpeg');
  assert.ok(story.length < out.display.length);
});

test('a selfie is cropped square, shrunk, and loses its location data', async () => {
  const withGps = await sharp(await fake(1600, 1200)).withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '38/1 54/1 0/1' } }).jpeg().toBuffer();
  const out = await selfieCopy(withGps);
  const m = await sharp(out).metadata();
  assert.equal(m.width, 480);
  assert.equal(m.height, 480);
  assert.equal(m.exif, undefined);
});

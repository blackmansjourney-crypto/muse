import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { stampSvg, scrawl, scrawlable, nightLabel } from '../../lib/stamp.js';
import { storyCopy } from '../../lib/photos.js';

test('scrawlable keeps only letters the hand can draw', () => {
  assert.equal(scrawlable('Chi-Cha Lounge'), 'CHI-CHA LOUNGE');
  assert.equal(scrawlable('Café & Bar <script>'), 'CAFE + BAR SCRIPT');
  assert.equal(scrawlable('"; drop'), 'DROP');
  assert.ok(scrawlable('A very long venue name that keeps going on').length <= 22);
});

test('the same words are always drawn the same way', () => {
  assert.equal(stampSvg(1080, 1620, { venue: 'Awakening', date: '11.30.26' }), stampSvg(1080, 1620, { venue: 'Awakening', date: '11.30.26' }));
  assert.notEqual(scrawl('PUBLIC BAR', 0, 0, 40).d, scrawl('CHI-CHA', 0, 0, 40).d);
});

test('a long name is shrunk to stay inside the photo', () => {
  const w = 1080;
  const svg = stampSvg(w, 1620, { venue: 'The Extremely Long Named Place', date: '12.03.26' });
  const xs = [...svg.matchAll(/[ML](-?[\d.]+) /g)].map((m) => Number(m[1]));
  assert.ok(Math.max(...xs) <= w, 'nothing is drawn past the right edge');
  assert.ok(Math.min(...xs) >= 0);
});

test('nothing unsafe reaches the SVG', () => {
  const svg = stampSvg(800, 1200, { venue: '"><script>alert(1)</script>', date: '<b>' });
  assert.ok(!svg.includes('script>alert'));
  assert.ok(!svg.includes('<b>'));
});

test('a night that runs past midnight keeps the evening date', () => {
  assert.equal(nightLabel('2026-12-05T06:30:00Z'), '12.04.26'); // 1:30am Saturday in DC is still Friday night
  assert.equal(nightLabel('2026-12-05T03:00:00Z'), '12.04.26'); // 10pm Friday
  assert.equal(nightLabel('2026-12-05T23:30:00Z'), '12.05.26'); // 6:30pm Saturday
});

test('the free Story photo is signed and still a valid picture', async () => {
  const base = await sharp({ create: { width: 1200, height: 1800, channels: 3, background: '#553322' } }).jpeg().toBuffer();
  const plain = await sharp(base).resize(1080, 1920, { fit: 'inside' }).jpeg().toBuffer();
  const out = await storyCopy(base, { venue: 'Chi-Cha Lounge', date: '12.04.26' });
  const meta = await sharp(out).metadata();
  assert.equal(meta.format, 'jpeg');
  assert.equal(meta.width, 1080);
  const a = await sharp(out).extract({ left: 0, top: meta.height - 300, width: 700, height: 300 }).stats();
  const b = await sharp(plain).extract({ left: 0, top: meta.height - 300, width: 700, height: 300 }).stats();
  assert.ok(Math.abs(a.channels[0].mean - b.channels[0].mean) > 2 || a.channels[0].stdev > b.channels[0].stdev + 2, 'the signature is drawn on the photo');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { BEACONS, beaconFor, SPOTS } from '../../lib/beacon.js';

test('a guest keeps the same color every time', () => {
  assert.deepEqual(beaconFor('B2'), beaconFor('B2'));
  assert.deepEqual(beaconFor('K77'), beaconFor('K77'));
});

test('every code gets a real color, even odd input', () => {
  for (const code of ['A1', 'Z99', '', null, undefined, 'B2', 'something long']) {
    assert.ok(BEACONS.includes(beaconFor(code)));
  }
});

test('colors are spread across guests, not all the same', () => {
  const seen = new Set();
  for (const l of 'ABCDEFGHJKLMNPRSTUVWXYZ') for (let n = 1; n < 100; n++) seen.add(beaconFor(l + n).name);
  assert.equal(seen.size, BEACONS.length);
});

test('each color has a name, a background and readable text', () => {
  const names = new Set();
  for (const b of BEACONS) {
    assert.match(b.bg, /^#[0-9A-F]{6}$/i);
    assert.match(b.fg, /^#[0-9A-F]{6}$/i);
    assert.notEqual(b.bg.toLowerCase(), b.fg.toLowerCase());
    names.add(b.name);
  }
  assert.equal(names.size, BEACONS.length);
});

test('text on every beacon color is readable', () => {
  const lum = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  for (const b of BEACONS) {
    const [hi, lo] = [lum(b.bg), lum(b.fg)].sort((x, y) => y - x);
    const ratio = (hi + 0.05) / (lo + 0.05);
    assert.ok(ratio >= 4, `${b.name} contrast is ${ratio.toFixed(2)}`);
  }
});

test('the "where are you" choices exist', () => {
  assert.ok(SPOTS.length >= 3);
  assert.ok(SPOTS.includes('Bar'));
});

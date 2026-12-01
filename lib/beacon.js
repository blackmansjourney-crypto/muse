// Each guest in line gets a color. When they are called, their phone turns that color
// so the photographer can spot it across a dark room. The number settles any ties.
export const BEACONS = [
  { name: 'Gold', bg: '#C9A961', fg: '#0A0A0A' },
  { name: 'Red', bg: '#C8402F', fg: '#F2EEE6' },
  { name: 'Blue', bg: '#2F6FD0', fg: '#F2EEE6' },
  { name: 'Green', bg: '#2E9E6B', fg: '#0A0A0A' },
  { name: 'Violet', bg: '#8A4FD0', fg: '#F2EEE6' },
  { name: 'White', bg: '#F2EEE6', fg: '#0A0A0A' },
  { name: 'Pink', bg: '#E0559A', fg: '#0A0A0A' },
  { name: 'Orange', bg: '#E58A2B', fg: '#0A0A0A' },
];
export function beaconFor(code) {
  let h = 0;
  for (const c of String(code || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return BEACONS[h % BEACONS.length];
}
export const SPOTS = ['Bar', 'Dance floor', 'Booth', 'Patio'];

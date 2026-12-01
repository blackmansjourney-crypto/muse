export default function manifest() {
  return {
    name: 'MUSE',
    short_name: 'MUSE',
    description: 'Nightlife photos, delivered while you are still in the room.',
    start_url: '/studio',
    display: 'standalone',
    background_color: '#0A0A0A',
    theme_color: '#0A0A0A',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}

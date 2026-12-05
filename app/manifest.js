export default function manifest() {
  return {
    name: 'MUSE',
    short_name: 'MUSE',
    description: 'Nightlife photos, delivered while you are still in the room.',
    start_url: '/studio',
    display: 'standalone',
    background_color: '#0D0B08',
    theme_color: '#0D0B08',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}

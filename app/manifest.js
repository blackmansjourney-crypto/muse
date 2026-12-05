export default function manifest() {
  return {
    name: 'MUSE',
    short_name: 'MUSE',
    description: 'Nightlife photos, delivered while you are still in the room.',
    start_url: '/studio',
    display: 'standalone',
    background_color: '#0A0A0A',
    theme_color: '#0A0A0A',
    icons: [
      { src: '/muse-icon-192.png?v=2', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/muse-icon-512.png?v=2', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}

import { Bodoni_Moda, Archivo } from 'next/font/google';
import './globals.css';
import { StudioLink } from '@/components/ui';

const display = Bodoni_Moda({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--f-display', display: 'swap' });
const sans = Archivo({ subsets: ['latin'], variable: '--f-sans', display: 'swap' });

export const metadata = {
  title: 'MUSE',
  description: 'Your photos from tonight. Private, and yours. Powered by ATCHÉ.',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'MUSE', statusBarStyle: 'black-translucent' },
  icons: {
    icon: [{ url: '/favicon.svg?v=2', type: 'image/svg+xml' }],
    apple: [{ url: '/apple-touch-icon.png?v=2', sizes: '180x180', type: 'image/png' }],
  },
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0A0A0A' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body>
        {children}
        <StudioLink />
      </body>
    </html>
  );
}

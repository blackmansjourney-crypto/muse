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
  other: { 'color-scheme': 'dark' },
};
// colorScheme 'dark' tells Chrome, Samsung Internet and others that MUSE is already dark, so their
// forced night mode does not repaint it (it turned the cream QR screen brown and the pay button muddy).
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0D0B08' };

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

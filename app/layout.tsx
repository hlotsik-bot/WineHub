import './globals.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Metadata, Viewport } from 'next';
import Nav from '@/components/Nav';

export const metadata: Metadata = {
  title: 'Винний хаб',
  description: 'Навчання вину українською: вино від А до Я — три рівні знань і програма для HoReCa, з інтерактивним атласом винних регіонів світу.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uk">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500&family=Golos+Text:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap" />
      </head>
      <body>
        <header className="bar">
          <a className="logo" href="/">Винний <em>хаб</em></a>
          <Nav />
        </header>
        <main className="views">{children}</main>
      </body>
    </html>
  );
}

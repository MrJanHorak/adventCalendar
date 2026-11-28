import type { Metadata } from 'next';
import '@fontsource-variable/inter';
import '@fontsource-variable/inter/wght-italic.css';
import '@fontsource-variable/lora';
import '@fontsource-variable/lora/wght-italic.css';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/jetbrains-mono/wght-italic.css';
import './globals.css';
import CharityBanner from '@/components/CharityBanner';
import CookieConsent from '@/components/CookieConsent';

export const metadata: Metadata = {
  title: 'Doorly Advent - Create Your Magical Calendar',
  description:
    'Create and share personalized advent calendars with your loved ones. Open a new surprise each day in December!',
  metadataBase: new URL('https://doorly-advent.vercel.app'),
  openGraph: {
    title: 'Doorly Advent - Create Your Magical Calendar',
    description:
      'Create and share personalized advent calendars with your loved ones. Open a new surprise each day in December!',
    url: 'https://doorly-advent.vercel.app',
    siteName: 'Doorly Advent',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Doorly Advent - Personalized Advent Calendars',
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Doorly Advent - Create Your Magical Calendar',
    description:
      'Create and share personalized advent calendars with your loved ones. Open a new surprise each day in December!',
    images: ['/og-image.png'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang='en'>
      <body className='antialiased'>
        {children}
        <CharityBanner />
        <CookieConsent />
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from 'next';
import { Hind_Siliguri } from 'next/font/google';
import AppHeader from '@/components/AppHeader';
import ServiceWorker from '@/components/ServiceWorker';
import './globals.css';

const bangla = Hind_Siliguri({
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-bangla',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'সেতু — ডিজিটাল প্রেসক্রিপশন', template: '%s · সেতু' },
  description: 'ডাক্তার থেকে ফার্মেসি পর্যন্ত নিরাপদ ডিজিটাল প্রেসক্রিপশন ও বিনামূল্যের ওষুধের হিসাব',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icons/icon.svg', apple: '/icons/icon.svg' },
  appleWebApp: { capable: true, title: 'সেতু', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  themeColor: '#0d8175',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" className={bangla.variable}>
      <body className="min-h-screen bg-white font-sans antialiased">
        <AppHeader />
        <main>{children}</main>
        <ServiceWorker />
      </body>
    </html>
  );
}

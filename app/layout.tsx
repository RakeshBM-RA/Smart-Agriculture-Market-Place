import type { Metadata } from 'next';
import './globals.css';
import AppShell from '@/components/layout/AppShell';
import AgriSmartAssistant from '@/components/AgriSmartAssistant';
import { MarketplaceProvider } from '@/lib/context/MarketplaceContext';

export const metadata: Metadata = {
  title: 'Smart Agriculture Marketplace | Fresh Farm Produce, IoT & Mandi Intelligence',
  description:
    'Direct farmer-to-buyer agricultural e-commerce platform integrating AI agronomy, real-time APMC mandi intelligence, and IoT precision farm monitoring.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 antialiased min-h-screen">
        <MarketplaceProvider>
          <AppShell>{children}</AppShell>
          <AgriSmartAssistant />
        </MarketplaceProvider>
      </body>
    </html>
  );
}

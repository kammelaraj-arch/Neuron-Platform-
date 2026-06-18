import type { Metadata } from 'next';
import './globals.css';
import { RootProviders } from '@/components/RootProviders';

export const metadata: Metadata = {
  title: 'Anvaya — Internal Portal',
  description: 'OneNess Technologies internal operations hub. Not for public distribution.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body><RootProviders>{children}</RootProviders></body>
    </html>
  );
}

import type { Metadata } from 'next';
import './globals.css';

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
      <body>{children}</body>
    </html>
  );
}

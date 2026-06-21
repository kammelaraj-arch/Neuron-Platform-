import type { Metadata } from 'next';
import { FamilyAppShell } from '@/components/family/FamilyAppShell';
import { ShareBasketProvider } from '@/context/share-basket';
import { ShareBasketBar } from '@/components/family/ShareBasketBar';

export const metadata: Metadata = {
  title: 'Anvaya — your family',
  robots: { index: false, follow: false },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ShareBasketProvider>
      <FamilyAppShell>{children}</FamilyAppShell>
      <ShareBasketBar />
    </ShareBasketProvider>
  );
}

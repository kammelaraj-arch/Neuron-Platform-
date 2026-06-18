import type { Metadata } from 'next';
import { FamilyAppShell } from '@/components/family/FamilyAppShell';

export const metadata: Metadata = {
  title: 'Anvaya — your family',
  robots: { index: false, follow: false },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <FamilyAppShell>{children}</FamilyAppShell>;
}

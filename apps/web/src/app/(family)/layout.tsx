import type { Metadata } from 'next';
import { FamilyShell } from '@/components/family/FamilyShell';

// Public family-app shell — light theme (distinct from the dark internal admin/ops portal).
// Wraps the journey in the control ThemeProvider (so anv-* controls render) + the onboarding
// state provider. Public, so indexing is allowed (the root layout marks the ops portal noindex).
export const metadata: Metadata = {
  title: 'Anvaya — your family, organised',
  description: 'Bring your family’s scattered information into one trusted, private place.',
  robots: { index: true, follow: true },
};

export default function FamilyLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: '100vh', background: '#F4F6FA' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 22px', background: '#fff', borderBottom: '1px solid #ECEEF2' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 30, height: 30, borderRadius: 8, background: 'linear-gradient(135deg,#0A84FF,#5E5CE6)', color: '#fff', fontWeight: 800, fontSize: 16 }}>A</span>
        <strong style={{ fontSize: 16, color: '#101828', letterSpacing: '-0.01em' }}>Anvaya</strong>
        <span style={{ fontSize: 12, color: '#98A2B3', marginLeft: 4 }}>your family, organised</span>
      </header>
      <FamilyShell>{children}</FamilyShell>
    </div>
  );
}

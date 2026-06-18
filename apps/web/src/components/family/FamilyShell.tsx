'use client';

// Client shell for the public family app — wraps the journey in the control ThemeProvider
// (anv-* styles) + the onboarding state provider. Kept separate from the server layout so
// the layout can still export metadata.

import type { ReactNode } from 'react';
import { ThemeProvider } from '@anvaya/ui-web';
import { OnboardingProvider } from '@/context/onboarding';

export function FamilyShell({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <OnboardingProvider>
        <div style={{ maxWidth: 880, margin: '0 auto', padding: '28px 20px 56px' }}>{children}</div>
      </OnboardingProvider>
    </ThemeProvider>
  );
}

'use client';

// Client wrapper for the public family WIZARD pages — injects the control ThemeProvider
// (anv-* styles) and centres the flow. Onboarding state lives in the root provider, so it
// is shared with the (app) dashboard group.

import type { ReactNode } from 'react';
import { ThemeProvider } from '@anvaya/ui-web';

export function FamilyShell({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <div style={{ maxWidth: 880, margin: '0 auto', padding: '28px 20px 56px' }}>{children}</div>
    </ThemeProvider>
  );
}

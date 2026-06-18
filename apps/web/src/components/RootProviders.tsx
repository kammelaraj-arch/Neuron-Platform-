'use client';

// Hoists the onboarding state to the root so it spans the (family) wizard and the (app)
// dashboard route groups (their common ancestor). In-memory for now; persists to the API
// once deployed/wired.

import type { ReactNode } from 'react';
import { OnboardingProvider } from '@/context/onboarding';

export function RootProviders({ children }: { children: ReactNode }) {
  return <OnboardingProvider>{children}</OnboardingProvider>;
}

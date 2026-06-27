'use client';

// Add a family member — the modern, mobile-first 3-step Create flow (Who → Where → Address),
// then land on their profile (country tabs → category tree) to enrich progressively.

import { CreateMemberWizard } from '@/components/family/CreateMemberWizard';

export default function AddFamilyMemberPage() {
  return <CreateMemberWizard />;
}

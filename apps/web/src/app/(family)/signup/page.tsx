'use client';

// Sign up = the SAME guided wizard used to add a family member, in 'account' mode: Who (about you,
// no relationship) → Contact (email = sign-in) → Address → Secure (password + jurisdiction-aware
// legal consent). One streamlined flow — no separate signup form.

import { CreateMemberWizard } from '@/components/family/CreateMemberWizard';

export default function SignupPage() {
  return (
    <div style={{ padding: '8px 4px 32px' }}>
      <CreateMemberWizard mode="account" />
    </div>
  );
}

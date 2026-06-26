'use client';

// View / edit a family member — the SAME ProfileView capability as your own profile, loaded for
// the selected member via the authorized /persons/:id endpoint.

import { use } from 'react';
import { ProfileView } from '@/components/family/ProfileView';

export default function FamilyMemberPage({ params }: { params: Promise<{ personId: string }> }) {
  const { personId } = use(params);
  return <ProfileView personId={personId} />;
}

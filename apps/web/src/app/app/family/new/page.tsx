'use client';

// Add a family member — the SAME ProfileView capability (full person record) plus a relationship
// picker, not a separate slim form.

import { ProfileView } from '@/components/family/ProfileView';

export default function AddFamilyMemberPage() {
  return <ProfileView addMode />;
}

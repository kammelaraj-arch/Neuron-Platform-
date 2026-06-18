'use client';
import { SectionForm } from '@/components/family/SectionForm';
export default function ProfilePage() {
  return <SectionForm title="My profile" lead="Your name, photo and contact details — the basics of your record."
    groups={[{ title: 'About you', fields: ['full_name', 'title', 'date_of_birth', 'photo'] }, { title: 'Contact', fields: ['email', 'mobile'] }]} />;
}

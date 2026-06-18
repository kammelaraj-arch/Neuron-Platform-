'use client';
import { SectionForm } from '@/components/family/SectionForm';
export default function IdentityPage() {
  return <SectionForm title="Identity & documents" lead="Your government identifiers and key documents — kept secure and revealed only with step-up."
    groups={[{ title: 'Identifiers', fields: ['national_id', 'pan'] }, { title: 'Documents', fields: ['id_document'] }]} />;
}

'use client';
import { SectionForm } from '@/components/family/SectionForm';
export default function AddressPage() {
  return <SectionForm title="Address" lead="Your home address. We look it up the way your country expects."
    groups={[{ title: 'Home address', fields: ['postal_code', 'address'] }]} />;
}

'use client';

// Address section — rendered entirely from the control library: the metadata-driven AddressControl
// (controlType 'address') provides search-and-select, with the real per-country lookup injected by
// SectionForm (postcodes.io / Ideal Postcodes for UK, OpenStreetMap / Google for IN/US).
import { SectionForm } from '@/components/family/SectionForm';

export default function AddressPage() {
  return <SectionForm title="Address" lead="Your home address. Search your postcode and pick your property — we look it up the way your country expects."
    groups={[{ title: 'Home address', fields: ['postal_code', 'address'] }]} />;
}

'use client';

// Information Library — the expandable tree of everything a family keeps through life:
// passports, utilities, insurance, mortgages and more. Filed by type, each item links to
// the person or organisation it concerns.

import { InfoTree } from '@/components/family/InfoTree';

export default function LibraryPage() {
  return (
    <div>
      <h1 className="fam-h1">Information library</h1>
      <p className="fam-lead">Everything your family needs through life, organised. Expand a category to see what it holds — passports, utilities, insurance, mortgages and more — and file each document where it belongs.</p>
      <InfoTree />
    </div>
  );
}

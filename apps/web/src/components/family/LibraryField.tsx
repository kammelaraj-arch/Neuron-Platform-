'use client';

// One Information-Library field rendered through the OneFabric control library (controlled).
// A RecordField → ControlContract (recordFieldContract) → the right ui-web control
// (text / date / dropdown / multiline). Shared by the capture form and the profile page so
// every field looks and validates identically.

import { useMemo } from 'react';
import { TextControl, DateFieldControl, DropdownControl, MultiLineTextControl } from '@anvaya/ui-web';
import type { RegionCode } from '@anvaya/contracts';
import { recordFieldContract } from '@/lib/record-contracts';
import type { RecordField } from '@/lib/record-fields';

export function LibraryField({ field, country, value, onChange }: {
  field: RecordField; country: RegionCode; value: string; onChange: (v: string) => void;
}) {
  // Contract carries the metadata (label, validation, format); the live value flows via props.
  const contract = useMemo(() => recordFieldContract(field, country, ''), [field, country]);
  const handle = (v: unknown) => onChange(String(v ?? ''));
  if (field.type === 'date') return <DateFieldControl contract={contract} value={value} onChange={handle} />;
  if (field.type === 'select') return <DropdownControl contract={contract} value={value} onChange={handle} />;
  if (field.type === 'textarea') return <MultiLineTextControl contract={contract} value={value} onChange={handle} />;
  return <TextControl contract={contract} value={value} onChange={handle} />;
}

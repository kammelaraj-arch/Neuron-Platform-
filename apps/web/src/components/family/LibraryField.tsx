'use client';

// One Information-Library field rendered through the OneFabric control library — the SAME
// path the admin record screen uses: a RecordField → ControlContract (recordFieldContract)
// → MetadataField (FieldShell chrome: tier icon + label + info (i) + metadata hint) → the
// registry control body for the field's ASSIGNED control id (controlType). The field uses
// ONLY its attached control; nothing is a bare HTML form element. Controlled so forms save.

import { useMemo } from 'react';
import { ThemeProvider } from '@anvaya/ui-web';
import { MetadataField, createDefaultRegistry } from '@anvaya/metadata-renderer';
import type { RegionCode } from '@anvaya/contracts';
import { recordFieldContract } from '@/lib/record-contracts';
import type { RecordField } from '@/lib/record-fields';

// One shared registry of control-library controls for the whole app surface.
const registry = createDefaultRegistry();

export function LibraryField({ field, country, value, onChange, circleId = 'profile' }: {
  field: RecordField; country: RegionCode; value: string; onChange: (v: string) => void; circleId?: string;
}) {
  // Contract carries the metadata (label, the assigned control id, validation, format,
  // classification); the live value flows via props.
  const contract = useMemo(() => recordFieldContract(field, country, value), [field, country, value]);
  return (
    <ThemeProvider>
      <MetadataField
        contract={contract}
        registry={registry}
        circleId={circleId}
        mode="edit"
        allowFieldEdit={false}
        value={value}
        onChange={(v) => onChange(v == null ? '' : String(v))}
      />
    </ThemeProvider>
  );
}

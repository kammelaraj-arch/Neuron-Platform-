'use client';

// One Information-Library field rendered through the OneFabric control library — the SAME
// path the admin record screen uses: a RecordField → ControlContract (recordFieldContract)
// → MetadataField (FieldShell chrome: tier icon + label + info (i) + metadata hint) → the
// registry control body for the field's ASSIGNED control id (controlType). The field uses
// ONLY its attached control; nothing is a bare HTML form element. Controlled so forms save.

import { useEffect, useMemo, useRef } from 'react';
import { ThemeProvider } from '@anvaya/ui-web';
import { MetadataField, createDefaultRegistry } from '@anvaya/metadata-renderer';
import type { RegionCode } from '@anvaya/contracts';
import { recordFieldContract } from '@/lib/record-contracts';
import type { RecordField } from '@/lib/record-fields';
import { useShareBasket } from '@/context/share-basket';

// Field types whose value is plain text and worth collecting into the share basket.
const SHAREABLE = new Set(['text', 'phone', 'email', 'select', 'date', 'textarea', undefined]);

// One shared registry of control-library controls for the whole app surface.
const registry = createDefaultRegistry();

export function LibraryField({ field, country, value, onChange, circleId = 'profile', locale, editing }: {
  field: RecordField; country: RegionCode; value: string; onChange: (v: string) => void; circleId?: string;
  /** Locale override so labels/help/validation translate by the user's selected language. */
  locale?: string;
  /** Force the field to stay editable (no read-only/✎ flip). Used in capture flows like the
   *  Create wizard, where every field should be a live input, not a view-with-edit affordance. */
  editing?: boolean;
}) {
  // Contract carries the metadata (label, the assigned control id, validation, format,
  // classification); the live value flows via props.
  const contract = useMemo(() => recordFieldContract(field, country, value, locale), [field, country, value, locale]);
  const basket = useShareBasket();
  // Seed the field's optional default value once, when it starts empty.
  const seeded = useRef(false);
  useEffect(() => {
    if (!seeded.current && field.defaultValue && (value == null || String(value) === '')) {
      seeded.current = true;
      onChange(field.defaultValue);
    }
  }, [field.defaultValue, value, onChange]);
  // When a value is already set the field shows READ-ONLY with an edit (✎) icon — click it to
  // change just that field. Empty fields open directly editable. (Restores the per-field edit
  // affordance.) Validation errors render inline beneath the control.
  // A date is built across three dropdowns (day · month · year); if we flipped it to read-only the
  // moment it became complete, the field would switch under the user's hands mid-entry (the month
  // pick "wouldn't hold"). So dates stay editable inline; other fields keep the view+✎ affordance.
  const hasValue = !editing && value != null && String(value).trim() !== '' && field.type !== 'date';
  const shareable = SHAREABLE.has(field.type);
  return (
    <ThemeProvider>
      <MetadataField
        contract={contract}
        registry={registry}
        circleId={circleId}
        mode={hasValue ? 'view' : 'edit'}
        allowFieldEdit
        value={value}
        onChange={(v) => onChange(v == null ? '' : String(v))}
        {...(shareable ? { onAddToShare: (v: string) => basket.add({ fieldName: field.key, label: field.label, value: v }) } : {})}
      />
    </ThemeProvider>
  );
}

/** A boolean checkbox rendered through the control library (CheckboxControl), so toggles in the
 *  family app go through the same metadata-driven path as every other field — no bare <input>. */
export function LibraryCheckbox({ fieldKey, label, info, country, checked, onChange, circleId }: {
  fieldKey: string; label: string; info?: string; country: RegionCode; checked: boolean; onChange: (v: boolean) => void; circleId?: string;
}) {
  return (
    <LibraryField
      field={{ key: fieldKey, label, type: 'checkbox', ...(info ? { info } : {}) }}
      country={country}
      editing
      value={checked ? 'true' : 'false'}
      onChange={(v) => onChange(v === 'true')}
      {...(circleId ? { circleId } : {})}
    />
  );
}

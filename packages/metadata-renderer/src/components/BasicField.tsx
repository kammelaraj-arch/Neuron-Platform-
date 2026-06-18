import type { ControlRendererProps } from '../registry/control-registry';

// Minimal renderer BODY for non-sensitive fields — value/input only. The label and
// info (i) icon are provided uniformly by FieldShell, so chrome is never hard-coded
// per control. Editable when the server allows it (canEdit && !readOnly); otherwise a
// read-only display. Rich inputs (date pickers, dropdowns) arrive with catalog groups
// 3–6; this proves the metadata→render→editability chain today.
export function BasicField({ contract }: ControlRendererProps) {
  const editable = contract.permissions.canEdit && !contract.readOnly;
  return editable ? (
    <input
      aria-label={contract.label}
      defaultValue={contract.displayValue}
      readOnly={false}
      style={{ padding: 8, border: '1px solid #d4d4d4', borderRadius: 8, fontSize: 14, width: '100%' }}
    />
  ) : (
    <span>{contract.displayValue}</span>
  );
}

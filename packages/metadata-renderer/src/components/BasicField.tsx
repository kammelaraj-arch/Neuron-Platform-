import type { ControlRendererProps } from '../registry/control-registry';

// Minimal renderer BODY for non-sensitive fields — value/input only. The label and
// info (i) icon are provided uniformly by FieldShell, so chrome is never hard-coded
// per control. Editable when the server allows it (canEdit && !readOnly); otherwise a
// read-only display. Rich inputs (date pickers, dropdowns) arrive with catalog groups
// 3–6; this proves the metadata→render→editability chain today.
export function BasicField({ contract, value, onChange }: ControlRendererProps) {
  const editable = contract.permissions.canEdit && !contract.readOnly;
  if (!editable) return <span>{contract.displayValue}</span>;
  const controlled = onChange !== undefined;
  return (
    <input
      aria-label={contract.label}
      className="anv-input"
      {...(controlled
        ? { value: value === undefined || value === null ? '' : String(value), onChange: (e) => onChange(e.target.value) }
        : { defaultValue: contract.displayValue })}
    />
  );
}

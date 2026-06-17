import type { ControlRendererProps } from '../registry/control-registry';

// Minimal renderer for non-sensitive fields. Editable when the server allows it
// (canEdit && !readOnly); otherwise a read-only display. Rich input controls
// (date pickers, dropdowns, etc.) arrive with catalog groups 3–6; this proves the
// metadata→render→editability chain today.
export function BasicField({ contract }: ControlRendererProps) {
  const editable = contract.permissions.canEdit && !contract.readOnly;
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
      <span style={{ color: '#475569' }}>{contract.label}</span>
      {editable ? (
        <input
          aria-label={contract.label}
          defaultValue={contract.displayValue}
          readOnly={false}
          style={{ padding: 8, border: '1px solid #d4d4d4', borderRadius: 8, fontSize: 14 }}
        />
      ) : (
        <span>{contract.displayValue}</span>
      )}
    </label>
  );
}

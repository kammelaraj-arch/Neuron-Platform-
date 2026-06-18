import type { ReactNode } from 'react';
import type { ControlContract } from '@anvaya/contracts';
import { ProvenancePopover } from '@anvaya/ui-web';

// FieldShell — the uniform chrome around EVERY control. All of it is read from the
// resolved ControlContract (which is itself derived from the Fabric field metadata);
// nothing here is hard-coded per field. Renders:
//   - the display label (contract.label ← CatalogField.displayName) + required marker
//   - the (i) info icon (ProvenancePopover) on every field, sensitive or not
//   - a one-line metadata hint (control type · format · validation) proving the
//     properties come from metadata
// The control body (input / secure value) is passed as children.

export interface FieldShellProps {
  contract: ControlContract;
  children: ReactNode;
  whoCanSee?: string;
  auditHref?: string;
}

function metaHint(contract: ControlContract): string {
  const parts: string[] = [contract.controlType];
  if (contract.formatting.dateFormat) parts.push(contract.formatting.dateFormat);
  if (contract.formatting.decimalPlaces !== undefined) parts.push(`${contract.formatting.decimalPlaces} dp`);
  if (contract.reference) parts.push(`→ ${contract.reference.entityId}`);
  const pattern = contract.validation.find((r) => r.regex);
  if (pattern) parts.push(pattern.message);
  return parts.join(' · ');
}

export function FieldShell({ contract, children, whoCanSee, auditHref }: FieldShellProps) {
  const required = contract.validation.some((r) => r.required);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <label style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>
          {contract.label}
          {required ? <span style={{ color: '#B11F1F' }} aria-hidden="true"> *</span> : null}
        </label>
        <ProvenancePopover
          provenance={contract.provenance}
          {...(whoCanSee !== undefined ? { whoCanSee } : {})}
          {...(auditHref !== undefined ? { auditHref } : {})}
        />
      </div>
      {children}
      <span style={{ fontSize: 11, color: '#94A3B8' }}>{metaHint(contract)}</span>
    </div>
  );
}

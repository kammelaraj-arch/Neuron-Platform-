import type { ReactNode } from 'react';
import type { ControlContract } from '@anvaya/contracts';
import { ProvenancePopover, Icon, tierIcon, securityLevelToTier } from '@anvaya/ui-web';

// FieldShell — the uniform, premium chrome around EVERY control. All of it is read
// from the resolved ControlContract (itself derived from the Fabric field metadata);
// nothing here is hard-coded per field. Renders:
//   - a sensitivity tier PILL (icon + word, colour-coded) — never colour alone (a11y)
//   - the display label (contract.label ← CatalogField.displayName) + required marker
//   - a verified / assurance badge when the value is verified
//   - the (i) info icon (ProvenancePopover) on every field, sensitive or not
//   - a one-line metadata hint rendered as chips (control type · format · validation),
//     proving the properties come from metadata
// The control body (input / secure value) is passed as children.

export interface FieldShellProps {
  contract: ControlContract;
  children: ReactNode;
  whoCanSee?: string;
  auditHref?: string;
  /** Whether this field is currently being edited at field level (controls the ✎/✓ icon). */
  editing?: boolean;
  /** When provided, render a per-field edit toggle (✎ to edit one field, ✓ when done). */
  onToggleEdit?: () => void;
  /** Validation error to show under the control (red), when the value is invalid. */
  error?: string;
}

const TIER = {
  standard: { fg: '#1B7A3D', label: 'Standard' },
  sensitive: { fg: '#9A6700', label: 'Sensitive' },
  restricted: { fg: '#B11F1F', label: 'Restricted' },
} as const;

function metaChips(contract: ControlContract): string[] {
  const parts: string[] = [contract.controlType];
  if (contract.formatting.dateFormat) parts.push(contract.formatting.dateFormat);
  if (contract.formatting.decimalPlaces !== undefined) parts.push(`${contract.formatting.decimalPlaces} dp`);
  if (contract.reference) parts.push(`→ ${contract.reference.entityId}`);
  const pattern = contract.validation.find((r) => r.regex);
  if (pattern) parts.push(pattern.message);
  return parts;
}

export function FieldShell({ contract, children, whoCanSee, auditHref, editing, onToggleEdit, error }: FieldShellProps) {
  const required = contract.validation.some((r) => r.required);
  const tier = securityLevelToTier[contract.classification.securityLevel];
  const t = TIER[tier];
  const verified = contract.verificationState === 'verified';
  const assurance = contract.assuranceLevel ? Math.round(contract.assuranceLevel * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
      {/* Header: tier ICON (no word — see the Glossary) · label · required — then the
          verified icon + (i) provenance popover pushed to the right. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
        <Icon name={tierIcon[tier]} size={17} color={t.fg} title={`${t.label} — sensitivity tier (see Glossary)`} />
        <label
          style={{ fontSize: 14, fontWeight: 600, color: '#1F2A3D', letterSpacing: '-0.01em', ...(contract.helpText ? { cursor: 'help' } : {}) }}
          {...(contract.helpText ? { title: contract.helpText } : {})}
        >
          {contract.label}
        </label>
        {contract.helpText ? (
          <span title={contract.helpText} aria-label={contract.helpText} style={{ display: 'inline-flex', cursor: 'help' }}>
            <Icon name="info" size={14} color="#98A2B3" />
          </span>
        ) : null}
        {required ? (
          <span style={{ color: '#B11F1F', fontSize: 15, fontWeight: 700, lineHeight: 1 }} title="Required">*</span>
        ) : null}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {verified ? (
            <Icon name="shield-check" size={15} color="#1B7A3D" title={`Verified${assurance ? ` · ${assurance}% assurance` : ''}`} />
          ) : null}
          {onToggleEdit ? (
            <button type="button" onClick={onToggleEdit} aria-label={editing ? 'Done editing' : 'Edit field'}
              title={editing ? 'Done' : 'Edit this field'} style={{ display: 'inline-flex', background: 'transparent', border: 'none', cursor: 'pointer', padding: 0 }}>
              <Icon name={editing ? 'check' : 'edit'} size={15} color={editing ? '#1B7A3D' : '#5B6472'} />
            </button>
          ) : null}
          <ProvenancePopover
            provenance={contract.provenance}
            {...(whoCanSee !== undefined ? { whoCanSee } : {})}
            {...(auditHref !== undefined ? { auditHref } : {})}
          />
        </span>
      </div>

      {children}

      {error ? (
        <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#B42318', fontWeight: 500 }}>
          <Icon name="shield-alert" size={13} color="#B42318" /> {error}
        </div>
      ) : null}

      <div className="anv-meta">
        {metaChips(contract).map((c, i) => (
          <span key={i} className="chip">{c}</span>
        ))}
      </div>
    </div>
  );
}

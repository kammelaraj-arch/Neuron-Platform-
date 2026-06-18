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

export function FieldShell({ contract, children, whoCanSee, auditHref }: FieldShellProps) {
  const required = contract.validation.some((r) => r.required);
  const tier = securityLevelToTier[contract.classification.securityLevel];
  const t = TIER[tier];
  const verified = contract.verificationState === 'verified';
  const assurance = contract.assuranceLevel ? Math.round(contract.assuranceLevel * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
      {/* Header: tier pill · label · required — then verified badge + (i) pushed right. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span className={`anv-tier anv-tier-${tier}`} title={`${tier} sensitivity`}>
          <Icon name={tierIcon[tier]} size={11} color={t.fg} /> {t.label}
        </span>
        <label style={{ fontSize: 13.5, fontWeight: 600, color: '#1F2A3D', letterSpacing: '-0.01em' }}>
          {contract.label}
        </label>
        {required ? (
          <span style={{ color: '#B11F1F', fontSize: 14, fontWeight: 700, lineHeight: 1 }} title="Required">*</span>
        ) : null}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {verified ? (
            <span className="anv-verified" title={`Verified · ${assurance}% assurance`}>
              <Icon name="shield-check" size={13} color="#1B7A3D" /> Verified{assurance ? ` ${assurance}%` : ''}
            </span>
          ) : null}
          <ProvenancePopover
            provenance={contract.provenance}
            {...(whoCanSee !== undefined ? { whoCanSee } : {})}
            {...(auditHref !== undefined ? { auditHref } : {})}
          />
        </span>
      </div>

      {children}

      <div className="anv-meta">
        {metaChips(contract).map((c, i) => (
          <span key={i} className="chip">{c}</span>
        ))}
      </div>
    </div>
  );
}

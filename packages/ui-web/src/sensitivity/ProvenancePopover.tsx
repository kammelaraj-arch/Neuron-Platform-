import { useState } from 'react';
import type { Provenance } from '@anvaya/contracts';
import { colors, spacing } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';
import { VerifiedField } from './indicators';

// The "(i)" affordance: source document, who set it & when, verification, and a
// link into the audit log. Shows only non-PII provenance metadata.
export interface ProvenancePopoverProps {
  provenance: Provenance;
  /** Optional human summary of who can see this field (server-provided). */
  whoCanSee?: string;
  /** Optional deep link into the audit log for this field. */
  auditHref?: string;
  /** Optional field help/info text (from the catalog) — shown at the top of the popover so a
   *  single (i) icon carries BOTH the help text and the provenance (no duplicate info icon). */
  helpText?: string;
}

export function ProvenancePopover({ provenance, whoCanSee, auditHref, helpText }: ProvenancePopoverProps) {
  const [open, setOpen] = useState(false);
  const setAt = new Date(provenance.setAt).toISOString().slice(0, 10);

  return (
    <span
      style={{ position: 'relative', display: 'inline-flex' }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label="Show provenance details"
        onClick={() => setOpen((o) => !o)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        style={{ display: 'inline-flex', color: colors.neutral500, cursor: 'help' }}
      >
        <Icon name="info" size={14} color={colors.neutral500} />
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="Provenance"
          style={{
            position: 'absolute',
            top: '120%',
            left: 0,
            zIndex: 10,
            minWidth: 240,
            padding: spacing[3],
            background: colors.white,
            border: `1px solid ${colors.neutral200}`,
            borderRadius: 8,
            boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
            fontSize: 12,
            color: colors.neutral700,
            display: 'flex',
            flexDirection: 'column',
            gap: spacing[1.5],
          }}
        >
          {helpText ? (
            <div style={{ color: colors.neutral700, lineHeight: 1.45, paddingBottom: spacing[1.5], borderBottom: `1px solid ${colors.neutral200}` }}>
              {helpText}
            </div>
          ) : null}
          <div>
            <strong>Set by:</strong> {provenance.setBy}
          </div>
          <div>
            <strong>Set on:</strong> {setAt}
          </div>
          {provenance.sourceDocumentId ? (
            <div>
              <strong>Source:</strong> {provenance.sourceDocumentId}
            </div>
          ) : null}
          <VerifiedField state={provenance.verificationState} assuranceLevel={provenance.assuranceLevel} />
          {whoCanSee ? (
            <div>
              <strong>Who can see:</strong> {whoCanSee}
            </div>
          ) : null}
          {auditHref ? (
            <a href={auditHref} style={{ color: colors.blue600, fontWeight: 600 }}>
              View audit trail
            </a>
          ) : null}
        </div>
      ) : null}
    </span>
  );
}

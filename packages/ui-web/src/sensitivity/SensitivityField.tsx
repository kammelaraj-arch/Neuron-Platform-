import { useEffect, useState } from 'react';
import type { ControlContract } from '@anvaya/contracts';
import { useFieldPolicy, useReveal } from '@anvaya/ui-core';
import { spacing, colors } from '@anvaya/design-tokens';
import { SensitivityBorder } from './SensitivityBorder';
import { MaskedField, RedactedField } from './masked';
import { ProvenancePopover } from './ProvenancePopover';
import { RevealStepUpModal } from './RevealStepUpModal';
import { AuditBadge } from './indicators';

export interface SensitivityFieldProps {
  contract: ControlContract;
  circleId: string;
  purpose?: string;
  /** Optional human summary of who can see this field (server-provided). */
  whoCanSee?: string;
  auditHref?: string;
  /**
   * When true, render only the tier border + value + reveal/step-up — no internal
   * label or provenance icon. Used when an outer FieldShell owns that chrome (so it's
   * identical across all controls). Defaults to false for standalone use.
   */
  hideChrome?: boolean;
}

/**
 * Flagship secure field. ALL security logic lives in ui-core hooks
 * (useFieldPolicy + useReveal); this component only renders the server's
 * decision. Audit emission happens inside useReveal, so no render skin can
 * bypass it.
 *
 * - standard   → value visible
 * - sensitive  → masked, one-tap reveal
 * - restricted → redacted, PIN step-up reveal
 */
export function SensitivityField({
  contract,
  circleId,
  purpose,
  whoCanSee,
  auditHref,
  hideChrome = false,
}: SensitivityFieldProps) {
  const policy = useFieldPolicy(contract);
  const { state, requestReveal } = useReveal({
    contract,
    circleId,
    ...(purpose !== undefined ? { purpose } : {}),
  });
  const [modalOpen, setModalOpen] = useState(false);

  const busy = state.status === 'requesting';
  const revealed = state.status === 'revealed';

  // Close the step-up modal once the server grants the reveal.
  useEffect(() => {
    if (revealed) setModalOpen(false);
  }, [revealed]);

  const startReveal = () => {
    if (policy.requiresStepUp || policy.requiredRevealMethod === 'pin') {
      setModalOpen(true);
    } else {
      void requestReveal('tap');
    }
  };

  let valueNode: React.ReactNode;
  if (!policy.canView) {
    valueNode = <RedactedField />;
  } else if (revealed && state.decryptedValue !== null) {
    valueNode = <span style={{ fontFamily: 'var(--anvaya-mono, monospace)' }}>{state.decryptedValue}</span>;
  } else if (policy.effectiveMasking === 'none') {
    valueNode = <span>{contract.displayValue}</span>;
  } else if (policy.effectiveMasking === 'masked') {
    valueNode = <MaskedField masked={contract.displayValue} onReveal={startReveal} busy={busy} />;
  } else {
    valueNode = <RedactedField note="Reveal requires additional authorisation" />;
  }

  return (
    <SensitivityBorder tier={policy.tier}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[1] }}>
        {hideChrome ? null : (
          <label style={{ fontSize: 12, color: colors.neutral500 }}>{contract.label}</label>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2] }}>
          {valueNode}
          {hideChrome ? null : (
            <ProvenancePopover
              provenance={contract.provenance}
              {...(whoCanSee !== undefined ? { whoCanSee } : {})}
              {...(auditHref !== undefined ? { auditHref } : {})}
            />
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2] }}>
          <AuditBadge />
        </div>
      </div>

      <RevealStepUpModal
        open={modalOpen}
        fieldLabel={contract.label}
        busy={busy}
        error={state.denialReason ?? state.error}
        onConfirm={(pin) => {
          void pin; // PIN is sent to the server via the reveal handler, never stored client-side
          void requestReveal('pin');
        }}
        onCancel={() => setModalOpen(false)}
      />
    </SensitivityBorder>
  );
}

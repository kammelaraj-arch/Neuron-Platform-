import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { ControlContract } from '@anvaya/contracts';
import { useFieldPolicy, useReveal } from '@anvaya/ui-core';
import { spacing, colors, sensitivityTierConfig } from '@anvaya/design-tokens';
import { SensitivityBorder, tierIcon } from './SensitivityBorder';
import { MaskedField, RedactedField } from './masked';
import { ProvenancePopover } from './ProvenancePopover';
import { RevealStepUpModal } from './RevealStepUpModal';
import { AuditBadge } from './indicators';
import { Icon } from '../primitives/Icon';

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

  // Inline layout (used inside FieldShell): leading tier icon + bordered value box
  // (tier colour; red for restricted) + Reveal/PIN action button — matches the mockup.
  if (hideChrome) {
    const cfg = sensitivityTierConfig[policy.tier]!;
    const borderCol = policy.tier === 'restricted' ? colors.red600 : cfg.borderColor;
    const canReveal = policy.canView && policy.effectiveMasking === 'masked' && !revealed;
    const stepUp = policy.requiresStepUp || policy.requiredRevealMethod === 'pin';
    let inner: ReactNode;
    if (!policy.canView) inner = <RedactedField />;
    else if (revealed && state.decryptedValue !== null)
      inner = <span style={{ fontFamily: 'var(--anvaya-mono, monospace)' }}>{state.decryptedValue}</span>;
    else if (policy.effectiveMasking === 'redacted') inner = <RedactedField note="Reveal requires authorisation" />;
    else
      inner = (
        <span style={{ fontFamily: policy.effectiveMasking === 'masked' ? 'var(--anvaya-mono, monospace)' : 'inherit' }}>
          {contract.displayValue}
        </span>
      );
    return (
      <>
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2] }}>
          <Icon name={tierIcon[policy.tier]} size={18} color={cfg.color} title={cfg.ariaLabel} />
          <div
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 38,
              display: 'flex',
              alignItems: 'center',
              border: `1.5px solid ${borderCol}`,
              borderRadius: 8,
              padding: '8px 10px',
            }}
          >
            {inner}
          </div>
          {canReveal ? (
            <button
              type="button"
              onClick={startReveal}
              disabled={busy}
              style={{
                flexShrink: 0,
                padding: '8px 14px',
                borderRadius: 8,
                border: `1px solid ${colors.neutral300}`,
                background: '#fff',
                color: colors.neutral700,
                fontSize: 13,
                fontWeight: 600,
                cursor: busy ? 'default' : 'pointer',
              }}
            >
              {busy ? '…' : stepUp ? 'PIN' : 'Reveal'}
            </button>
          ) : null}
        </div>
        <RevealStepUpModal
          open={modalOpen}
          fieldLabel={contract.label}
          busy={busy}
          error={state.denialReason ?? state.error}
          onConfirm={(pin) => {
            void pin;
            void requestReveal('pin');
          }}
          onCancel={() => setModalOpen(false)}
        />
      </>
    );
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

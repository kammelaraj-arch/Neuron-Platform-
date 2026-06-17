import { useState } from 'react';
import { colors, spacing } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';

// Break-glass / step-up modal for the restricted tier. PIN now; WebAuthn /
// biometric later (the method already exists in the contract for mobile).
// This collects the step-up factor and hands it to the caller — it never
// decides access itself (the server authorises via onRevealRequest).
export interface RevealStepUpModalProps {
  open: boolean;
  fieldLabel: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: (pin: string) => void;
  onCancel: () => void;
}

export function RevealStepUpModal({
  open,
  fieldLabel,
  busy,
  error,
  onConfirm,
  onCancel,
}: RevealStepUpModalProps) {
  const [pin, setPin] = useState('');
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Confirm identity to reveal ${fieldLabel}`}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.4)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm(pin);
        }}
        style={{
          background: colors.white,
          borderRadius: 12,
          padding: spacing[6],
          width: 'min(92vw, 360px)',
          display: 'flex',
          flexDirection: 'column',
          gap: spacing[3],
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], color: colors.red600 }}>
          <Icon name="shield-lock" size={20} color={colors.red600} />
          <strong style={{ color: colors.neutral900 }}>Confirm to reveal</strong>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: colors.neutral600 }}>
          Enter your PIN to reveal <strong>{fieldLabel}</strong>. This action is recorded in the
          audit log.
        </p>
        <label style={{ display: 'flex', flexDirection: 'column', gap: spacing[1], fontSize: 12 }}>
          PIN
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            autoFocus
            style={{
              padding: spacing[2],
              border: `1px solid ${colors.neutral300}`,
              borderRadius: 8,
              fontSize: 16,
            }}
          />
        </label>
        {error ? (
          <span role="alert" style={{ color: colors.red600, fontSize: 12 }}>
            {error}
          </span>
        ) : null}
        <div style={{ display: 'flex', gap: spacing[2], justifyContent: 'flex-end' }}>
          <button type="button" onClick={onCancel} style={{ color: colors.neutral600, padding: spacing[2] }}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || pin.length === 0}
            style={{
              background: colors.red600,
              color: colors.white,
              padding: `${spacing[2]} ${spacing[4]}`,
              borderRadius: 8,
              fontWeight: 600,
              opacity: busy || pin.length === 0 ? 0.6 : 1,
            }}
          >
            {busy ? 'Verifying…' : 'Reveal'}
          </button>
        </div>
      </form>
    </div>
  );
}

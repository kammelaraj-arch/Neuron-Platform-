import { colors, spacing } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';

const mono = { fontFamily: 'var(--anvaya-mono, monospace)', letterSpacing: '0.05em' };

// --- Masked value with a reveal affordance (sensitive tier). ---
export interface MaskedFieldProps {
  /** Pre-masked display string from the server (e.g. '•••• 1234'). */
  masked: string;
  onReveal?: () => void;
  busy?: boolean;
  revealLabel?: string;
}

export function MaskedField({ masked, onReveal, busy, revealLabel = 'Reveal' }: MaskedFieldProps) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[2] }}>
      <span style={mono}>{masked}</span>
      {onReveal ? (
        <button
          type="button"
          onClick={onReveal}
          disabled={busy}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: spacing[1],
            color: colors.blue600,
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          <Icon name="eye" size={14} color={colors.blue600} />
          {busy ? 'Revealing…' : revealLabel}
        </button>
      ) : null}
    </span>
  );
}

// --- Fully redacted value — no reveal affordance (no permission / restricted). ---
export function RedactedField({ note }: { note?: string }) {
  return (
    <span
      style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1], color: colors.neutral500 }}
      title={note ?? 'You do not have permission to view this value'}
    >
      <Icon name="lock" size={14} color={colors.neutral500} />
      <span style={mono}>Redacted</span>
    </span>
  );
}

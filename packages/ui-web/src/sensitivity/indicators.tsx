import type { SensitivityTier } from '@anvaya/design-tokens';
import { sensitivityTierConfig, colors, spacing } from '@anvaya/design-tokens';
import type { PermissionDecision, VerificationState } from '@anvaya/contracts';
import { Icon } from '../primitives/Icon';
import { VisuallyHidden } from '../a11y/VisuallyHidden';

const pill = (bg: string, fg: string) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: spacing[1],
  padding: `2px ${spacing[2]}`,
  borderRadius: 9999,
  fontSize: 11,
  fontWeight: 600,
  background: bg,
  color: fg,
});

// --- Text label for a sensitivity tier (colour + icon + text). ---
export function SensitivityLabel({ tier }: { tier: SensitivityTier }) {
  const cfg = sensitivityTierConfig[tier]!;
  return <span style={{ color: cfg.color, fontSize: 12, fontWeight: 600 }}>{cfg.label}</span>;
}

// --- Compact summary of the server's permission decision (read-only display). ---
export function PermissionBadge({ permissions }: { permissions: PermissionDecision }) {
  const allowed: string[] = [];
  if (permissions.canView) allowed.push('View');
  if (permissions.canEdit) allowed.push('Edit');
  if (permissions.canShare) allowed.push('Share');
  if (permissions.canExport) allowed.push('Export');
  const text = allowed.length ? allowed.join(' · ') : 'No access';
  return (
    <span style={pill(colors.blue50, colors.blue700)} title={`You can: ${text}`}>
      <Icon name="lock" size={12} color={colors.blue700} />
      {text}
    </span>
  );
}

// --- Indicates a field has audit logging on every sensitive action. ---
export function AuditBadge() {
  return (
    <span style={pill(colors.neutral100, colors.neutral600)}>
      <Icon name="fact_check" size={12} color={colors.neutral600} />
      Audited
      <VisuallyHidden>Actions on this field are recorded in the tamper-evident audit log</VisuallyHidden>
    </span>
  );
}

// --- Shows whether a value has been independently verified (assurance). ---
const verificationCopy: Record<VerificationState, { label: string; color: string }> = {
  unverified: { label: 'Unverified', color: colors.neutral500 },
  verified: { label: 'Verified', color: colors.green600 },
  disputed: { label: 'Disputed', color: colors.amber600 },
  expired: { label: 'Verification expired', color: colors.red600 },
};

export function VerifiedField({
  state,
  assuranceLevel,
}: {
  state: VerificationState;
  assuranceLevel?: number;
}) {
  const copy = verificationCopy[state]!;
  const pct = assuranceLevel !== undefined ? ` (${Math.round(assuranceLevel * 100)}%)` : '';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing[1], color: copy.color, fontSize: 12 }}>
      <Icon name={state === 'verified' ? 'check' : 'info'} size={12} color={copy.color} />
      {copy.label}
      {pct}
    </span>
  );
}

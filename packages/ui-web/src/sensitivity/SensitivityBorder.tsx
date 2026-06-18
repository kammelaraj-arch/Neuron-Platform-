import type { ReactNode } from 'react';
import type { SensitivityTier } from '@anvaya/design-tokens';
import { sensitivityTierConfig, spacing } from '@anvaya/design-tokens';
import type { IconName } from '../primitives/Icon';
import { Icon } from '../primitives/Icon';
import { VisuallyHidden } from '../a11y/VisuallyHidden';

// Tier → icon. a11y rule: never communicate sensitivity by colour alone —
// always colour + icon + text (or SR-only text when the label is hidden).
// Richer semantics: standard→shield-check (safe), sensitive→security, restricted→block.
export const tierIcon: Record<SensitivityTier, IconName> = {
  standard: 'shield-check',
  sensitive: 'security',
  restricted: 'block',
};

export interface SensitivityBorderProps {
  tier: SensitivityTier;
  children: ReactNode;
  showLabel?: boolean;
}

export function SensitivityBorder({ tier, children, showLabel = true }: SensitivityBorderProps) {
  // Complete records keyed by a finite union — access is always defined.
  const cfg = sensitivityTierConfig[tier]!;
  const iconName = tierIcon[tier]!;
  return (
    <div
      style={{
        border: `1px solid ${cfg.borderColor}`,
        borderLeft: `3px solid ${cfg.color}`,
        borderRadius: 8,
        padding: spacing[3],
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: spacing[1.5],
          marginBottom: spacing[1],
          color: cfg.color,
          fontSize: 12,
          fontWeight: 600,
        }}
      >
        <Icon name={iconName} size={14} color={cfg.color} title={cfg.ariaLabel} />
        {showLabel ? <span>{cfg.label}</span> : <VisuallyHidden>{cfg.ariaLabel}</VisuallyHidden>}
      </div>
      {children}
    </div>
  );
}

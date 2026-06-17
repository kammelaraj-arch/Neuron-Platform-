import type { SecurityLevel } from '@anvaya/contracts';
import { colors } from './colors';

export const SensitivityTier = {
  standard: 'standard', // public + personal → green border
  sensitive: 'sensitive', // confidential → amber border
  restricted: 'restricted', // secret + sensitive → red border
} as const;
export type SensitivityTier = (typeof SensitivityTier)[keyof typeof SensitivityTier];

/** Map SecurityLevel → SensitivityTier */
export const securityLevelToTier: Record<SecurityLevel, SensitivityTier> = {
  public: 'standard',
  personal: 'standard',
  confidential: 'sensitive',
  secret: 'restricted',
  sensitive: 'restricted',
};

export interface TierConfig {
  tier: SensitivityTier;
  color: string; // actual hex/CSS value from colors.ts
  borderColor: string;
  iconName: string; // icon identifier (e.g. 'shield-check', 'shield-alert', 'shield-lock')
  label: string; // English default label — server pre-localizes in production
  ariaLabel: string; // never color alone — always icon + text for a11y
}

export const sensitivityTierConfig: Record<SensitivityTier, TierConfig> = {
  standard: {
    tier: 'standard',
    color: colors.green600,
    borderColor: colors.green200,
    iconName: 'shield-check',
    label: 'Standard',
    ariaLabel: 'Standard sensitivity — this field is visible to authorised members',
  },
  sensitive: {
    tier: 'sensitive',
    color: colors.amber600,
    borderColor: colors.amber200,
    iconName: 'shield-alert',
    label: 'Sensitive',
    ariaLabel: 'Sensitive — tap to reveal with consent',
  },
  restricted: {
    tier: 'restricted',
    color: colors.red600,
    borderColor: colors.red200,
    iconName: 'shield-lock',
    label: 'Restricted',
    ariaLabel: 'Restricted — break-glass PIN required to reveal',
  },
};

import type { ControlContract, MaskingState } from '@anvaya/contracts';
import type { RevealMethod } from '@anvaya/contracts';
import type { SensitivityTier } from '@anvaya/design-tokens';
import { securityLevelToTier } from '@anvaya/design-tokens';

export interface FieldPolicy {
  canView: boolean;
  canEdit: boolean;
  canShare: boolean;
  canExport: boolean;
  isVisible: boolean;
  effectiveMasking: MaskingState;
  requiresStepUp: boolean;
  requiredRevealMethod: RevealMethod;
  tier: SensitivityTier;
}

/**
 * Resolves the effective field policy from a ControlContract.
 *
 * Key rules:
 * - Server permissions are the sole authority. The client never upgrades them.
 * - If permissions.canView === false, field is not visible and masking is 'redacted'.
 * - maskingState from the server is used as-is (server-decided).
 * - SecurityLevel maps to SensitivityTier via the design-tokens mapping.
 */
export function resolveFieldPolicy(contract: ControlContract): FieldPolicy {
  const { permissions, maskingState, classification } = contract;

  // If server says canView is false, treat as fully redacted regardless of maskingState
  const isVisible = permissions.canView;
  const effectiveMasking: MaskingState = permissions.canView ? maskingState : 'redacted';

  const tier = securityLevelToTier[classification.securityLevel];

  return {
    canView: permissions.canView,
    canEdit: permissions.canEdit,
    canShare: permissions.canShare,
    canExport: permissions.canExport,
    isVisible,
    effectiveMasking,
    requiresStepUp: permissions.requiresStepUp,
    requiredRevealMethod: permissions.requiredRevealMethod,
    tier,
  };
}

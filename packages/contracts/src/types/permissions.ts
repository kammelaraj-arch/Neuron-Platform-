import type { RevealMethod } from './reveal';

export interface PermissionDecision {
  canView: boolean;
  canEdit: boolean;
  canShare: boolean;
  canExport: boolean;
  requiresStepUp: boolean;
  requiredRevealMethod: RevealMethod;
  // Server is the authority — this is a read-only decision, never mutated client-side
}

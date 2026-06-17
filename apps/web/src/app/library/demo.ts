// DEMONSTRATION DATA — component gallery only. NOT real records and NOT business data.
// This is behaviour/showcase data (like a Storybook story), used solely to render the
// control library on the /library page. It is intentionally local to the app and is
// never imported by any product/data path.

import type { PermissionDecision } from '@anvaya/contracts';

export const demoPermissionViewOnly: PermissionDecision = {
  canView: true,
  canEdit: false,
  canShare: false,
  canExport: false,
  requiresStepUp: false,
  requiredRevealMethod: 'none',
};

export const demoPermissionFull: PermissionDecision = {
  canView: true,
  canEdit: true,
  canShare: true,
  canExport: true,
  requiresStepUp: false,
  requiredRevealMethod: 'none',
};

export const demoPermissionStepUp: PermissionDecision = {
  canView: true,
  canEdit: false,
  canShare: false,
  canExport: false,
  requiresStepUp: true,
  requiredRevealMethod: 'pin',
};

import type { ControlContract } from '@anvaya/contracts';
import { resolveFieldPolicy } from '@anvaya/ui-core';
import { SensitivityField } from '@anvaya/ui-web';
import type { ControlRegistry } from '../registry/control-registry';
import { resolveControlRenderer } from '../registry/control-registry';
import { BasicField } from './BasicField';
import { FieldShell } from './FieldShell';

export interface MetadataFieldProps {
  contract: ControlContract;
  circleId: string;
  registry: ControlRegistry;
  whoCanSee?: string;
  auditHref?: string;
}

// Renders a single resolved field, wrapped in the uniform FieldShell (label + info (i)
// icon + metadata hint — identical for EVERY control, all from the contract metadata).
// Control bodies are value/input only:
// - Sensitive (not viewable, masked/redacted, or non-standard tier) → SensitivityField
//   with hideChrome (security/reveal/audit logic lives in ui-core — cannot be bypassed;
//   the shell owns label/info).
// - Otherwise → the registered control for its type (fallback BasicField).
export function MetadataField({ contract, circleId, registry, whoCanSee, auditHref }: MetadataFieldProps) {
  const policy = resolveFieldPolicy(contract);
  const isSensitive =
    !policy.canView || contract.maskingState !== 'none' || policy.tier !== 'standard';

  const body = isSensitive ? (
    <SensitivityField contract={contract} circleId={circleId} hideChrome />
  ) : (
    <>{resolveControlRenderer(registry, contract.controlType, BasicField)({ contract, circleId })}</>
  );

  return (
    <FieldShell
      contract={contract}
      {...(whoCanSee !== undefined ? { whoCanSee } : {})}
      {...(auditHref !== undefined ? { auditHref } : {})}
    >
      {body}
    </FieldShell>
  );
}

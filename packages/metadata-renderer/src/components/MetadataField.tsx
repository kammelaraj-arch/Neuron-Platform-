import type { ControlContract } from '@anvaya/contracts';
import { resolveFieldPolicy } from '@anvaya/ui-core';
import { SensitivityField } from '@anvaya/ui-web';
import type { ControlRegistry } from '../registry/control-registry';
import { resolveControlRenderer } from '../registry/control-registry';
import { BasicField } from './BasicField';

export interface MetadataFieldProps {
  contract: ControlContract;
  circleId: string;
  registry: ControlRegistry;
}

// Decides how a single resolved field renders:
// - Sensitive (not viewable, masked/redacted, or non-standard tier) → SensitivityField
//   (security/reveal/audit logic lives there, in ui-core — cannot be bypassed).
// - Otherwise → the registered control for its type (fallback BasicField).
export function MetadataField({ contract, circleId, registry }: MetadataFieldProps) {
  const policy = resolveFieldPolicy(contract);
  const isSensitive =
    !policy.canView || contract.maskingState !== 'none' || policy.tier !== 'standard';

  if (isSensitive) {
    return <SensitivityField contract={contract} circleId={circleId} />;
  }

  const renderer = resolveControlRenderer(registry, contract.controlType, BasicField);
  return <>{renderer({ contract, circleId })}</>;
}

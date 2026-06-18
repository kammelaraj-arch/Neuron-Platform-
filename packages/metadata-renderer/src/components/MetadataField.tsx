import { useState } from 'react';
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
  /**
   * 'view' (read-only) or 'edit'. Records are safest read-only by default — set
   * mode='view' to lock the whole form against accidental edits. Default 'edit'
   * (controls are editable where the server permits), preserving the control gallery.
   */
  mode?: 'view' | 'edit';
  /** Show a per-field ✎ to edit ONE field while the form stays in view mode. */
  allowFieldEdit?: boolean;
}

// Renders a single resolved field, wrapped in the uniform FieldShell (tier icon + label
// + info (i) icon + metadata hint — identical for EVERY control, from the contract).
// View vs edit is an INTERACTION state layered over the contract's own read-only flag
// (permissions/metadata): a field that's permission-read-only stays read-only in every
// mode. Control bodies are value/input only:
// - Sensitive → SensitivityField (security/reveal/audit logic in ui-core, never bypassed).
// - Otherwise → the registered control for its type (fallback BasicField).
export function MetadataField({ contract, circleId, registry, whoCanSee, auditHref, mode = 'edit', allowFieldEdit = true }: MetadataFieldProps) {
  const [fieldEdit, setFieldEdit] = useState(false);

  const permissionEditable = contract.permissions.canEdit && !contract.readOnly;
  const editing = mode === 'edit' || fieldEdit;
  // Force read-only when not editing — without touching permission semantics.
  const effective: ControlContract = editing ? contract : { ...contract, readOnly: true };
  // Per-field pencil only makes sense in view mode for a permission-editable field.
  const canToggleEdit = allowFieldEdit && permissionEditable && mode === 'view';

  const policy = resolveFieldPolicy(effective);
  const isSensitive =
    !policy.canView || effective.maskingState !== 'none' || policy.tier !== 'standard';

  const body = isSensitive ? (
    <SensitivityField contract={effective} circleId={circleId} hideChrome />
  ) : (
    <>{resolveControlRenderer(registry, effective.controlType, BasicField)({ contract: effective, circleId })}</>
  );

  return (
    <FieldShell
      contract={contract}
      editing={fieldEdit}
      {...(canToggleEdit || fieldEdit ? { onToggleEdit: () => setFieldEdit((e) => !e) } : {})}
      {...(whoCanSee !== undefined ? { whoCanSee } : {})}
      {...(auditHref !== undefined ? { auditHref } : {})}
    >
      {body}
    </FieldShell>
  );
}

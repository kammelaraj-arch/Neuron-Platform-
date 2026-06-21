import { useRef, useState } from 'react';
import type { AuditEvent, ControlContract } from '@anvaya/contracts';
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
  /** Current value for controlled use (forms that collect/save values). */
  value?: unknown;
  /** Change handler — when present the field is controlled. */
  onChange?: (value: unknown) => void;
}

// Renders a single resolved field, wrapped in the uniform FieldShell (tier icon + label
// + info (i) icon + metadata hint — identical for EVERY control, from the contract).
// View vs edit is an INTERACTION state layered over the contract's own read-only flag
// (permissions/metadata): a field that's permission-read-only stays read-only in every
// mode. Control bodies are value/input only:
// - Sensitive → SensitivityField (security/reveal/audit logic in ui-core, never bypassed).
// - Otherwise → the registered control for its type (fallback BasicField).
export function MetadataField({ contract, circleId, registry, whoCanSee, auditHref, mode = 'edit', allowFieldEdit = true, value, onChange }: MetadataFieldProps) {
  const [fieldEdit, setFieldEdit] = useState(false);
  // Field-level audit: emit one `edit` AuditEvent the first time the user changes this
  // field in an editing session (no values/PII — see AuditEvent). Sensitive fields also
  // emit reveal/revealDenied from ui-core, so control-level audit is never bypassed.
  const editedRef = useRef(false);

  const permissionEditable = contract.permissions.canEdit && !contract.readOnly;
  const editing = mode === 'edit' || fieldEdit;
  // Force read-only when not editing — without touching permission semantics.
  const effective: ControlContract = editing ? contract : { ...contract, readOnly: true };
  // Per-field pencil only makes sense in view mode for a permission-editable field.
  const canToggleEdit = allowFieldEdit && permissionEditable && mode === 'view';

  const policy = resolveFieldPolicy(effective);
  const isSensitive =
    !policy.canView || effective.maskingState !== 'none' || policy.tier !== 'standard';

  // Controlled value/onChange flow only when the field is editable (a form that saves);
  // sensitive fields keep their reveal/audit path and are not wired for inline editing here.
  const controlled = editing && onChange !== undefined;
  const auditedOnChange = (next: unknown) => {
    if (!editedRef.current) {
      editedRef.current = true;
      const event: AuditEvent = { type: 'edit', fieldName: contract.fieldName, circleId, at: Date.now(), outcome: 'success' };
      try { contract.onAudit(event); } catch { /* audit must never break input */ }
    }
    onChange?.(next);
  };
  const body = isSensitive ? (
    <SensitivityField contract={effective} circleId={circleId} hideChrome />
  ) : (
    <>{resolveControlRenderer(registry, effective.controlType, BasicField)({
      contract: effective,
      circleId,
      ...(controlled ? { value, onChange: auditedOnChange } : {}),
    })}</>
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

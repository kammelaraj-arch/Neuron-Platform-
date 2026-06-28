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
  /** When provided, a value-set field shows an "add to share basket" icon that calls this. */
  onAddToShare?: (value: string) => void;
}

// Renders a single resolved field, wrapped in the uniform FieldShell (tier icon + label
// + info (i) icon + metadata hint — identical for EVERY control, from the contract).
// View vs edit is an INTERACTION state layered over the contract's own read-only flag
// (permissions/metadata): a field that's permission-read-only stays read-only in every
// mode. Control bodies are value/input only:
// - Sensitive → SensitivityField (security/reveal/audit logic in ui-core, never bypassed).
// - Otherwise → the registered control for its type (fallback BasicField).
// Run the contract's validation rules against a value → the first error message (or none).
// Empty + not-required is valid; the regex/maxLength rules only apply to a non-empty value.
function validate(contract: ControlContract, value: unknown): string | undefined {
  const str = value == null ? '' : String(value);
  for (const r of contract.validation) {
    if (r.required && str.trim() === '') return r.message;
    if (str === '') continue;
    if (r.regex) {
      try { if (!new RegExp(r.regex).test(str)) return r.message; } catch { /* bad pattern → skip */ }
    }
    if (r.maxLength !== undefined && str.length > r.maxLength) return r.message;
  }
  return undefined;
}

export function MetadataField({ contract, circleId, registry, whoCanSee, auditHref, mode = 'edit', allowFieldEdit = true, value, onChange, onAddToShare }: MetadataFieldProps) {
  const [fieldEdit, setFieldEdit] = useState(false);
  // `touched` gates error display — we don't shout at the user before they've typed.
  const [touched, setTouched] = useState(false);
  // Field-level audit: emit one `edit` AuditEvent the first time the user changes this
  // field in an editing session (no values/PII — see AuditEvent). Sensitive fields also
  // emit reveal/revealDenied from ui-core, so control-level audit is never bypassed.
  const editedRef = useRef(false);

  const permissionEditable = contract.permissions.canEdit && !contract.readOnly;
  // Once editing has begun (mode='edit', the per-field pencil, OR the user has started typing)
  // STAY editable — otherwise an empty field that flips to view as soon as it has a value
  // would unmount its input after the first keystroke (you could never finish typing).
  const editing = mode === 'edit' || fieldEdit || touched;
  // Force read-only when not editing — without touching permission semantics.
  const effective: ControlContract = editing ? contract : { ...contract, readOnly: true };
  // Per-field pencil only makes sense in view mode for a permission-editable field.
  const canToggleEdit = allowFieldEdit && permissionEditable && mode === 'view';

  const policy = resolveFieldPolicy(effective);
  // While the user is ACTIVELY editing an editable field, render the real input control even for a
  // higher-tier (amber/red) field — you can't enter a date into a masked field, and masking a value
  // you're typing yourself adds nothing. The tier shield still shows (FieldShell). Masking/reveal
  // still applies in VIEW mode and to fields the server marks non-editable.
  const activelyEditing = editing && permissionEditable;
  const isSensitive =
    !activelyEditing && (!policy.canView || effective.maskingState !== 'none' || policy.tier !== 'standard');

  // Controlled value/onChange flow only when the field is editable (a form that saves);
  // sensitive fields keep their reveal/audit path and are not wired for inline editing here.
  const controlled = editing && onChange !== undefined;
  const auditedOnChange = (next: unknown) => {
    if (!touched) setTouched(true);
    if (!editedRef.current) {
      editedRef.current = true;
      const event: AuditEvent = { type: 'edit', fieldName: contract.fieldName, circleId, at: Date.now(), outcome: 'success' };
      try { contract.onAudit(event); } catch { /* audit must never break input */ }
    }
    onChange?.(next);
  };
  // Show validation errors once the user has interacted (or for a non-empty pre-filled value
  // that's invalid). Only for editable, controlled, non-sensitive fields.
  const error = !isSensitive && controlled && (touched || (value != null && String(value) !== ''))
    ? validate(effective, value)
    : undefined;
  // Show the "add to share basket" icon when a value is set, the field isn't being edited,
  // and a basket handler is wired (so the user can collect set values to share).
  const valueSet = value != null && String(value).trim() !== '';
  const shareAction = onAddToShare && valueSet && !editing && !error
    ? () => onAddToShare(String(value))
    : undefined;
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
      {...(error ? { error } : {})}
      {...(shareAction ? { onAddToShare: shareAction } : {})}
    >
      {body}
    </FieldShell>
  );
}

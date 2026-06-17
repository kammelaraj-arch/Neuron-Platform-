import type {
  CatalogField,
  FieldDataType,
  ControlType,
  ControlContract,
  MaskingState,
  PermissionDecision,
  Provenance,
  VerificationState,
  Jurisdiction,
  LocaleContext,
  ValidationRule,
  AuditEvent,
  RevealRequest,
  RevealOutcome,
} from '@anvaya/contracts';

// Per-record, server-supplied runtime data for a field. The catalog provides the
// static shape (CatalogField); this provides the per-viewer/per-record decision.
// CRITICAL: `permissions` is the SERVER's decision — resolveControl never computes
// or upgrades it, it only assembles the ControlContract around it.
export interface ResolveControlInput {
  permissions: PermissionDecision;
  value: unknown;
  displayValue: string;
  maskingState?: MaskingState; // server-decided; defaults from canView
  verificationState?: VerificationState;
  assuranceLevel?: number;
  provenance: Provenance;
  jurisdiction: Jurisdiction;
  localeContext: LocaleContext;
  validation?: ValidationRule[];
  onAudit: (event: AuditEvent) => void;
  onRevealRequest: (request: RevealRequest) => Promise<RevealOutcome>;
}

const dataTypeToControl: Record<FieldDataType, ControlType> = {
  string: 'text',
  text: 'richText',
  integer: 'text',
  decimal: 'text',
  boolean: 'toggle',
  date: 'date',
  datetime: 'date',
  json: 'text',
  binary: 'fileUpload',
  reference: 'dropdown',
};

/** Derive a default UI control from the field's data type. */
export function deriveControlType(dataType: FieldDataType): ControlType {
  return dataTypeToControl[dataType] ?? 'text';
}

/**
 * Projects an OneFabric CatalogField + server-supplied per-record data into a
 * ControlContract the control library can render. Pure and deterministic.
 */
export function resolveControl(field: CatalogField, input: ResolveControlInput): ControlContract {
  const controlType = field.controlType ?? deriveControlType(field.dataType);
  const maskingState: MaskingState =
    input.maskingState ?? (input.permissions.canView ? 'none' : 'redacted');

  return {
    fieldName: field.name,
    label: field.displayName, // server pre-localizes in production
    controlType,
    value: input.value,
    displayValue: input.displayValue,
    readOnly: field.isReadOnly || !input.permissions.canEdit,
    maskingState,
    classification: field.classification,
    verificationState: input.verificationState ?? input.provenance.verificationState,
    assuranceLevel: input.assuranceLevel ?? input.provenance.assuranceLevel,
    provenance: input.provenance,
    permissions: input.permissions,
    jurisdiction: input.jurisdiction,
    localeContext: input.localeContext,
    validation: input.validation ?? [],
    visibilityRules: [],
    dependencies: [],
    formatting: {},
    onAudit: input.onAudit,
    onRevealRequest: input.onRevealRequest,
  };
}

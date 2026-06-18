import type {
  CatalogField,
  FieldDataType,
  ControlType,
  ControlContract,
  FieldFormatting,
  MaskingState,
  PermissionDecision,
  Provenance,
  VerificationState,
  Jurisdiction,
  LocaleContext,
  ValidationRule,
  ValidationPattern,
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
  /** Per-record id — completes the field address (entity.field.record) for updates/keys. */
  recordId?: string;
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

/** Catalog context for deriving control properties from Fabric field metadata. */
export interface ResolveControlContext {
  /** Shared validation-pattern registry — `field.validationPatternId` resolves here. */
  validationPatterns?: ValidationPattern[];
}

/** Resolve a localized string: full tag (hi-IN) → language (hi) → fallback. */
function pickLocalized(map: Record<string, string> | undefined, locale: string, fallback: string): string {
  if (!map) return fallback;
  if (map[locale]) return map[locale] as string;
  const lang = locale.split('-')[0];
  if (lang && map[lang]) return map[lang] as string;
  return fallback;
}

/**
 * Build the field's validation rules FROM the catalog metadata (not hand-authored):
 * - `validationPatternId` → the shared `ValidationPattern.pattern` (regex)
 * - `isRequired` → a required rule
 * - `dataLength` → a maxLength rule
 * Server-supplied per-record rules (`input.validation`) are appended after.
 */
function deriveValidation(
  field: CatalogField,
  ctx: ResolveControlContext | undefined,
  serverRules: ValidationRule[] | undefined,
  locale: string,
  label: string,
): ValidationRule[] {
  const rules: ValidationRule[] = [];
  if (field.isRequired) {
    rules.push({ ruleId: `${field.name}.required`, message: `${label} is required`, severity: 'error', required: true });
  }
  const pattern = field.validationPatternId
    ? ctx?.validationPatterns?.find((p) => p.id === field.validationPatternId)
    : undefined;
  if (pattern) {
    rules.push({
      ruleId: pattern.id,
      message: pickLocalized(pattern.descriptionI18n, locale, pattern.description ?? pattern.title ?? `${label} format is invalid`),
      severity: 'error',
      regex: pattern.pattern,
      ...(pattern.jurisdictionCode ? { jurisdictionCode: pattern.jurisdictionCode } : {}),
    });
  }
  if (field.dataLength && (field.dataType === 'string' || field.dataType === 'text')) {
    rules.push({ ruleId: `${field.name}.maxLength`, message: `Max ${field.dataLength} characters`, severity: 'error', maxLength: field.dataLength });
  }
  return [...rules, ...(serverRules ?? [])];
}

/** Derive display formatting from field metadata: date format + numeric precision. */
function deriveFormatting(field: CatalogField, controlType: ControlType): FieldFormatting {
  if (controlType === 'date' || controlType === 'secureDate') {
    const j = field.jurisdiction;
    return { dateFormat: j === 'US' ? 'MM/DD/YYYY' : 'DD/MM/YYYY' };
  }
  if (field.dataType === 'decimal') return { decimalPlaces: 2 };
  if (field.dataType === 'integer') return { decimalPlaces: 0 };
  return {};
}

/**
 * Projects an OneFabric CatalogField + server-supplied per-record data into a
 * ControlContract the control library can render. Pure and deterministic.
 */
export function resolveControl(
  field: CatalogField,
  input: ResolveControlInput,
  ctx?: ResolveControlContext,
): ControlContract {
  const controlType = field.controlType ?? deriveControlType(field.dataType);
  const maskingState: MaskingState =
    input.maskingState ?? (input.permissions.canView ? 'none' : 'redacted');

  // The field's own jurisdiction (metadata) takes precedence over the ambient one.
  const jurisdiction: Jurisdiction = field.jurisdiction
    ? { ...input.jurisdiction, code: field.jurisdiction }
    : input.jurisdiction;

  // Multi-language: resolve the label for the active locale from field metadata.
  const locale = input.localeContext.locale;
  const label = pickLocalized(field.displayNameI18n, locale, field.displayName);

  return {
    fieldName: field.name,
    label,
    controlType,
    // Stable field address — entity + field (+ record) for field-level keys/updates.
    binding: { entityId: field.entityId, fieldId: field.id, ...(input.recordId ? { recordId: input.recordId } : {}) },
    value: input.value,
    displayValue: input.displayValue,
    readOnly: field.isReadOnly || !input.permissions.canEdit,
    maskingState,
    classification: field.classification,
    verificationState: input.verificationState ?? input.provenance.verificationState,
    assuranceLevel: input.assuranceLevel ?? input.provenance.assuranceLevel,
    provenance: input.provenance,
    permissions: input.permissions,
    jurisdiction,
    localeContext: input.localeContext,
    // Properties come from the Fabric field metadata: regex from the ValidationPattern,
    // required/maxLength from the field, date/number format derived, jurisdiction from
    // the field, and the reference target from fkEntityId.
    validation: deriveValidation(field, ctx, input.validation, locale, label),
    visibilityRules: [],
    dependencies: [],
    formatting: deriveFormatting(field, controlType),
    ...(field.fkEntityId ? { reference: { entityId: field.fkEntityId } } : {}),
    onAudit: input.onAudit,
    onRevealRequest: input.onRevealRequest,
  };
}

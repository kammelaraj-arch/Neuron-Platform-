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
  JurisdictionCode,
  LocaleContext,
  ValidationRule,
  ValidationPattern,
  JurisdictionFieldRule,
  FieldKind,
  AuditEvent,
  RevealRequest,
  RevealOutcome,
} from '@anvaya/contracts';
import { jurisdictionRule, jurisdictionRuleSet, addressManualEntryAllowed } from '@anvaya/contracts';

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
  /** Option list for choice controls (dropdown/radio/multiSelect) — server/lookup supplied. */
  options?: { value: string; label: string }[];
  /** Typeahead/FK-lookup config — matched rows + display style (server search supplies). */
  lookup?: ControlContract['lookup'];
  /** Upload config override (multiple/folder/camera/accept). Defaults derive by control type. */
  upload?: ControlContract['upload'];
  /** Per-field control options (e.g. date `calendar`) — the field's attached control config. */
  controlOptions?: Record<string, unknown>;
  /** Address lookup hook — runs the per-country address API for the address control. */
  onAddressSearch?: ControlContract['onAddressSearch'];
  /** Resolve a Google Places prediction to its full structured address. */
  onAddressResolve?: ControlContract['onAddressResolve'];
  /** Map-picker config hook — whether an interactive map is configured (+ the browser key). */
  onAddressMapConfig?: ControlContract['onAddressMapConfig'];
  /** Company lookup hook — runs the per-country company registry for the company control. */
  onCompanySearch?: ControlContract['onCompanySearch'];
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
  countryRule: JurisdictionFieldRule | undefined,
): ValidationRule[] {
  const rules: ValidationRule[] = [];
  if (field.isRequired) {
    rules.push({ ruleId: `${field.name}.required`, message: `${label} is required`, severity: 'error', required: true });
  }
  const pattern = field.validationPatternId
    ? ctx?.validationPatterns?.find((p) => p.id === field.validationPatternId)
    : undefined;
  if (pattern) {
    // An explicit per-field pattern wins over the jurisdiction default.
    rules.push({
      ruleId: pattern.id,
      message: pickLocalized(pattern.descriptionI18n, locale, pattern.description ?? pattern.title ?? `${label} format is invalid`),
      severity: 'error',
      regex: pattern.pattern,
      ...(pattern.jurisdictionCode ? { jurisdictionCode: pattern.jurisdictionCode } : {}),
    });
  } else if (countryRule) {
    // Centrally-managed jurisdiction rule (PIN/postcode/ZIP, phone, national id, ...).
    rules.push({ ruleId: `${countryRule.kind}.${field.jurisdiction ?? ''}`, message: countryRule.message, severity: 'error', regex: countryRule.regex });
  }
  if (field.dataLength && (field.dataType === 'string' || field.dataType === 'text')) {
    rules.push({ ruleId: `${field.name}.maxLength`, message: `Max ${field.dataLength} characters`, severity: 'error', maxLength: field.dataLength });
  }
  return [...rules, ...(serverRules ?? [])];
}

/** Derive display formatting from the jurisdiction RuleSet + field metadata. */
function deriveFormatting(field: CatalogField, controlType: ControlType, jurisdictionCode: JurisdictionCode): FieldFormatting {
  const set = jurisdictionRuleSet(jurisdictionCode);
  if (controlType === 'date' || controlType === 'secureDate') {
    return { dateFormat: set.dateFormat }; // centrally managed per jurisdiction
  }
  if (field.fieldKind === 'currency' || field.dataType === 'decimal') {
    return { decimalPlaces: 2, currencyCode: set.currencyCode };
  }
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

  // Centrally-managed regional variation: if the field declares a semantic kind
  // (postal_code/phone/national_id/...), pull the country-correct rule (label, regex,
  // example) from the Jurisdiction RuleSet for the effective jurisdiction.
  const countryRule: JurisdictionFieldRule | undefined = field.fieldKind
    ? jurisdictionRule(jurisdiction.code, field.fieldKind as FieldKind)
    : undefined;

  // Multi-language label: localized field label wins; else the country term (PIN/
  // Postcode/ZIP) from the rule; else the base displayName.
  const locale = input.localeContext.locale;
  const label = pickLocalized(field.displayNameI18n, locale, countryRule?.label ?? field.displayName);
  // Help/info text resolved for the locale (translated by preferred language when provided).
  const helpText = pickLocalized(field.infoTextI18n, locale, field.infoText ?? '');
  // Format hint shown inside the control: prefer the jurisdiction example (e.g. AAAAA9999A),
  // else the validation pattern's title — but never the generic "text/long text" fallbacks.
  const pat = field.validationPatternId ? ctx?.validationPatterns?.find((p) => p.id === field.validationPatternId) : undefined;
  const patTitle = pat?.title && !/^(text|long text)/i.test(pat.title) ? pat.title : undefined;
  const placeholder = countryRule?.example ?? patTitle;

  return {
    fieldName: field.name,
    label,
    ...(helpText ? { helpText } : {}),
    ...(placeholder ? { placeholder } : {}),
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
    validation: deriveValidation(field, ctx, input.validation, locale, label, countryRule),
    visibilityRules: [],
    dependencies: [],
    formatting: deriveFormatting(field, controlType, jurisdiction.code),
    ...(input.options ? { options: input.options } : {}),
    ...(field.fkEntityId ? { reference: { entityId: field.fkEntityId } } : {}),
    // Address manual-entry fallback is centrally governed by the jurisdiction ruleset.
    ...(controlType === 'address' ? { addressConfig: { allowManualEntry: addressManualEntryAllowed(jurisdiction.code) } } : {}),
    // Typeahead/FK-lookup config (matched rows + display style) passes through from the server.
    ...(input.lookup ? { lookup: input.lookup } : {}),
    // Per-field control options (the field's attached control configuration).
    ...(input.controlOptions ? { controlOptions: input.controlOptions } : {}),
    // Address lookup hook (search-and-select via the per-country provider API).
    ...(input.onAddressSearch ? { onAddressSearch: input.onAddressSearch } : {}),
    ...(input.onAddressResolve ? { onAddressResolve: input.onAddressResolve } : {}),
    ...(input.onAddressMapConfig ? { onAddressMapConfig: input.onAddressMapConfig } : {}),
    ...(input.onCompanySearch ? { onCompanySearch: input.onCompanySearch } : {}),
    // Upload capabilities by control type (dangerous types are always blocked centrally).
    ...(controlType === 'imageUpload' ? { upload: { multiple: true, camera: true, accept: 'image/*', ...input.upload } } : {}),
    ...(controlType === 'fileUpload' ? { upload: { multiple: true, folder: true, ...input.upload } } : {}),
    onAudit: input.onAudit,
    onRevealRequest: input.onRevealRequest,
  };
}

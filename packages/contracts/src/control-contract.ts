import type { Classification } from './types/classification';
import type { Jurisdiction, LocaleContext } from './types/jurisdiction';
import type { PermissionDecision } from './types/permissions';
import type { RevealMethod, RevealRequest, RevealOutcome } from './types/reveal';
import type { AuditEvent, AuditEventType } from './types/audit';
import type { ValidationRule, ValidationResult } from './types/validation';
import type { Provenance, VerificationState } from './types/provenance';
import type { ControlType } from './types/metadata';

export type MaskingState = 'none' | 'masked' | 'redacted';

export interface VisibilityRule {
  dependsOnField: string;
  condition: 'equals' | 'notEquals' | 'isEmpty' | 'isNotEmpty';
  value?: unknown;
  action: 'show' | 'hide';
}

export interface FieldDependency {
  fieldName: string;
  relationship: 'enables' | 'populates' | 'validates';
}

export interface FieldFormatting {
  /** Date format pattern (e.g. 'DD/MM/YYYY') */
  dateFormat?: string;
  /** Number of decimal places */
  decimalPlaces?: number;
  /** Currency code (ISO 4217) */
  currencyCode?: string;
  /** Whether to mask partial value (e.g. last 4 digits only) */
  partialMask?: boolean;
  /** Mask character to use */
  maskChar?: string;
}

/**
 * ControlContract — the heart of the Anvaya field standard.
 *
 * This interface structurally prevents the client from granting itself access:
 * - `permissions` is a received object (PermissionDecision), never constructed client-side.
 * - `maskingState` is server-decided and read-only.
 * - `value` may be null/undefined if masked/redacted — the client cannot un-redact.
 */
export interface ControlContract {
  fieldName: string;
  label: string; // resolved for localeContext.locale (from field metadata)
  /** Help / info text for the field, resolved for the locale (from CatalogField.infoText).
   *  Shown on hover of the info icon. Absent when the field has no help text. */
  helpText?: string;
  /** Placeholder shown INSIDE the control hinting the expected format (e.g. AAAAA9999A).
   *  Derived from the field's format/validation; absent for free text. */
  placeholder?: string;
  controlType: ControlType;

  /**
   * Stable field address — entity + field (+ record). REQUIRED for any field that is
   * encrypted or editable: field-level envelope encryption derives the per-field key
   * from this address, and field-level updates (patch one field) target it. Sourced
   * from CatalogField.entityId / CatalogField.id and the per-record id.
   */
  binding: { entityId: string; fieldId: string; recordId?: string };

  value: unknown; // raw value (may be null if masked/redacted)
  displayValue: string; // formatted display value (pre-formatted by server)

  readOnly: boolean;

  maskingState: MaskingState; // 'none' | 'masked' | 'redacted'

  classification: Classification; // securityLevel + scope + category + retention + temporal

  verificationState: VerificationState;
  assuranceLevel: number; // 0.0–1.0
  provenance: Provenance;

  permissions: PermissionDecision; // SERVER DECISION — client never mutates this

  jurisdiction: Jurisdiction;
  localeContext: LocaleContext;

  validation: ValidationRule[];
  visibilityRules: VisibilityRule[];
  dependencies: FieldDependency[];

  formatting: FieldFormatting;

  /**
   * Option list for choice controls (dropdown/multiSelect/radioGroup). Server/lookup
   * supplied (e.g. resolved from `reference` or an enum). Absent for free-text fields.
   */
  options?: { value: string; label: string }[];

  /**
   * For reference/lookup controls (dropdown/typeahead): the catalog entity this field
   * points at (from CatalogField.fkEntityId). Lets the control load its option source
   * without hard-coding it. Absent for non-reference fields.
   */
  reference?: { entityId: string };

  /**
   * Config for the address control (derived centrally from the Jurisdiction RuleSet).
   * The control is always search-and-select; `allowManualEntry` only governs whether a
   * "not found → enter manually" fallback is offered (true for India; false for UK/US
   * where postal lookup is authoritative). Absent for non-address fields.
   */
  addressConfig?: { allowManualEntry: boolean };

  /**
   * Config for the typeahead / FK-lookup control (reference fields). The control stores
   * the selected FOREIGN KEY id as `value` and the chosen row's text as `displayValue`
   * — the same key-vs-display split as the address control. Matched rows are shown in a
   * multi-column `table` or stacked `list` style. In production `rows` come from a
   * server search against `reference.entityId`; seeded here until the backend lands.
   * Absent for non-lookup fields.
   */
  lookup?: {
    /** Multi-column table or stacked list presentation of matches. Default: 'table'. */
    displayStyle?: 'table' | 'list';
    /** Column headers for the matched rows. */
    columns?: string[];
    /** Offer a "Create new" row that opens the quick-create flow. Default: true. */
    allowCreate?: boolean;
    /** Candidate rows: `id` is the FK stored on select; `cells` map to `columns`. */
    rows?: { id: string; cells: string[] }[];
  };

  /**
   * Config for the file / image upload controls. Dangerous types (executables, scripts,
   * installers, archives) are ALWAYS blocked centrally (see file-safety) regardless of
   * these flags; `accept` may further narrow what's allowed. Absent for non-upload fields.
   */
  upload?: {
    /** Allow selecting multiple files. */
    multiple?: boolean;
    /** Offer a "Choose folder" option (directory upload). */
    folder?: boolean;
    /** Offer a "Take photo" option using the device camera. */
    camera?: boolean;
    /** Optional accept allowlist (e.g. 'image/*', '.pdf') layered on top of the block list. */
    accept?: string;
  };

  /**
   * Per-field configuration for the assigned control — the "control options" attached to
   * THIS field in the fabric. A generic bag so each control can be configured per field
   * without changing the contract shape. Known keys today:
   *  - date: `calendar` (boolean) → also offer a clickable calendar picker alongside the
   *    day/month/year dropdowns; `displayFormat` ('country' | 'iso') → read-only display.
   * Absent when the field uses the control's defaults.
   */
  controlOptions?: Record<string, unknown>;

  // Hooks — provided by the host app, called by the control library
  onAudit: (event: AuditEvent) => void;
  onRevealRequest: (request: RevealRequest) => Promise<RevealOutcome>;
  /**
   * Address lookup hook — host-provided, runs the per-country address API (UK postcodes.io,
   * IN/US Google, etc.) for the search-and-select address control. The control never hard-codes
   * results; when this is absent it shows a "lookup not configured" state (no fake data).
   */
  onAddressSearch?: (query: string) => Promise<AddressSearchResult[]>;
  /**
   * Resolve a search prediction to its FULL structured address. Google Places returns lightweight
   * autocomplete predictions (a place id + description); the control calls this on select to fetch
   * the complete address (line, area, city, district, state, postcode + coordinates). Providers
   * that already return full results in onAddressSearch don't need this.
   */
  onAddressResolve?: (placeId: string) => Promise<AddressSearchResult | null>;
  /**
   * Map-picker config hook — returns whether an interactive map (Google Maps JS) is configured for
   * this region and, if so, the browser API key. The control offers an OPTIONAL "pick on a map"
   * mode (search + draggable pin) when configured; absent/unconfigured ⇒ no map button.
   */
  onAddressMapConfig?: () => Promise<{ configured: boolean; key?: string }>;
  /**
   * Company lookup hook — host-provided, runs the per-country company registry (UK → Companies
   * House via the governed dedapi channel; other countries plug in their registry) for the
   * search-and-select company control. The control never hard-codes results; when this is absent
   * it shows a "lookup not configured" state (no fake data, no free-text entry).
   */
  onCompanySearch?: (query: string) => Promise<CompanyHit[]>;
}

/** One company-registry candidate returned by the per-country provider (e.g. Companies House). */
export interface CompanyHit {
  /** Stable registry reference/number (stored alongside the chosen name). */
  ref: string;
  /** Official registered company name (the value stored in the field). */
  name: string;
  /** Secondary line — status / registered address / registry label. */
  sublabel?: string;
  /** Whether the registry verified this organisation. */
  verified?: boolean;
}

/** One address-lookup candidate returned by the per-country provider. `id` is the provider's
 *  stable key when available (the app stores it as the address's unique id). */
export interface AddressSearchResult {
  id?: string;
  label: string;
  /** Building / apartment / society / establishment name (Google `name`) — a first-class field, as
   *  it isn't part of the postal address components. */
  building?: string;
  line1?: string;
  line2?: string;
  city?: string;
  locality?: string;
  district?: string;
  county?: string;
  state?: string;
  postcode?: string;
  pinCode?: string;
  zip?: string;
  country?: string;
  /** Google Places prediction key — present on a lightweight prediction that must be resolved to a
   *  full address via onAddressResolve before it can be stored. */
  placeId?: string;
  /** Geographic coordinates (when known) — used to pinpoint the address on the map picker. */
  latitude?: number;
  longitude?: number;
  /** Which provider produced this result (e.g. 'postcodes.io', 'google') — saved with the address. */
  provider?: string;
}

// Re-export types that consumers of ControlContract commonly need
export type {
  AuditEvent,
  AuditEventType,
  ValidationRule,
  ValidationResult,
  VerificationState,
  RevealMethod,
  RevealRequest,
  RevealOutcome,
};

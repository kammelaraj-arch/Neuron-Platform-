// Bridge the Information Library's jurisdiction-aware field definitions (record-fields.ts)
// into the OneFabric control library. Each RecordField is projected into a CatalogField and
// run through the real `resolveControl` pipeline — so the capture form renders with the SAME
// metadata-driven controls as the rest of the app (label, validation, date/number format and
// jurisdiction all derived from metadata), not hand-rolled <input> elements.

import type {
  CatalogField, ControlContract, ControlType, FieldDataType, Jurisdiction, RegionCode, ValidationPattern, AddressSearchResult, CompanyHit,
} from '@anvaya/contracts';
import { resolveControl } from '@anvaya/metadata-renderer';
import type { RecordField } from './record-fields';
import { fieldRegex } from './field-validation';
import { emitClientAudit } from './observability';
import { api, apiEnabled } from './api';

// Real address lookup, routed to the caller's COUNTRY fabric (UK postcodes.io, IN/US Google).
// The provider + any API key live in that cell; the gateway proxies /address there. No demo
// data: when the backend isn't wired the control shows a not-configured state.
async function searchAddress(query: string, region?: RegionCode): Promise<AddressSearchResult[]> {
  if (!apiEnabled()) return [];
  // Pass the FIELD's country so the lookup uses that jurisdiction's provider (an India address
  // search hits the India provider, not the caller's account region).
  const res = await api.address.lookup(query, region);
  return res.candidates.map((c) => ({ ...c, provider: res.provider }));
}
// Resolve a Google Places prediction to its full structured address (called on select).
async function resolveAddress(placeId: string, region?: RegionCode): Promise<AddressSearchResult | null> {
  if (!apiEnabled()) return null;
  const res = await api.address.resolve(placeId, region);
  return res.candidate ? { ...res.candidate, provider: 'google' } : null;
}
// Company search/select, routed to the FIELD's country registry via the governed dedapi channel
// (UK → Companies House). Same shape as the address lookup — only the data point differs.
async function searchCompanies(query: string, region?: RegionCode): Promise<CompanyHit[]> {
  if (!apiEnabled()) return [];
  const res = await api.federation.orgSearch(query, region);
  return res.results.map((o) => ({ ref: o.ref, name: o.name, ...(o.sector ? { sublabel: o.sector } : {}), verified: o.verified }));
}

const PRIVACY_REGIME: Record<RegionCode, string> = { IN: 'DPDP_2023', UK: 'UK_GDPR', US: 'CCPA' };
const LOCALE: Record<RegionCode, string> = { IN: 'en-IN', UK: 'en-GB', US: 'en-US' };

// Map a field's assigned control to the control-library control id (ControlType). The
// renderer uses ONLY this attached control.
const controlFor = (t: RecordField['type']): ControlType =>
  t === 'textarea' ? 'multilineText'
  : t === 'select' ? 'dropdown'
  : t === 'date' ? 'date'
  : t === 'phone' ? 'phone'
  : t === 'email' ? 'email'
  : t === 'image' ? 'imageUpload'
  : t === 'address' ? 'address'
  : t === 'company' ? 'company'
  : t === 'password' ? 'secureText'
  : t === 'checkbox' ? 'checkbox'
  : 'text';

const dataTypeFor = (t: RecordField['type']): FieldDataType =>
  t === 'date' ? 'date' : t === 'textarea' ? 'text' : 'string';

const RTL = new Set(['ur', 'ks', 'sd']);

/** Project one Information-Library field into a render-ready ControlContract — including its
 *  mandatory validation regex, so the capture form validates exactly as the catalog declares.
 *  `locale` (optional) overrides the country default so labels/help/validation translate by the
 *  user's selected language. */
export function recordFieldContract(field: RecordField, country: RegionCode, value: string, locale?: string): ControlContract {
  const now = Date.now();
  const controlType = controlFor(field.type);
  const regex = fieldRegex(field, country);
  const catalogField: CatalogField = {
    id: `f_${field.key}`, isActive: true, status: 'active', createdAt: now, updatedAt: now,
    entityId: 'e_record', name: field.key, displayName: field.label,
    ...(field.info ? { infoText: field.info } : {}),
    ...(field.infoI18n ? { infoTextI18n: field.infoI18n } : {}),
    dataType: dataTypeFor(field.type), controlType,
    nullable: true, isPrimaryKey: false, isForeignKey: false,
    validationPatternId: regex.id,
    classification: { securityLevel: field.securityLevel ?? 'personal', scope: 'family', category: field.category ?? 'primary', retention: 'lifetime', temporal: 'current' },
    // Required defaults from the importance axis (primary ⇒ required); the field's explicit
    // `required` overrides (admin can force-require or relax any field).
    isRequired: field.required ?? (field.category === 'primary'), isReadOnly: false, criticality: 'medium',
    search: { quickSearchable: false, advancedSearchable: true, quickView: false },
  };
  const validationPatterns: ValidationPattern[] = [
    { id: regex.id, isActive: true, status: 'active', createdAt: now, updatedAt: now, pattern: regex.pattern, title: regex.title, description: regex.title },
  ];
  const jurisdiction: Jurisdiction = {
    code: country, privacyRegime: PRIVACY_REGIME[country] ?? 'UK_GDPR', defaultRetention: 'lifetime',
  };
  return resolveControl(catalogField, {
    permissions: { canView: true, canEdit: true, canShare: false, canExport: false, requiresStepUp: false, requiredRevealMethod: 'none' },
    value, displayValue: value,
    ...(field.options ? { options: field.options.map((o) => ({ value: o, label: o })) } : {}),
    ...(field.controlOptions ? { controlOptions: field.controlOptions } : {}),
    provenance: { setBy: 'user', setAt: now, verificationState: 'unverified', assuranceLevel: 0 },
    jurisdiction,
    localeContext: { locale: locale ?? LOCALE[country] ?? 'en-GB', direction: locale && RTL.has(locale) ? 'rtl' : 'ltr' },
    // Field/control-level audit + observability: reveal/edit/view events flow here.
    onAudit: (event) => emitClientAudit(event),
    onRevealRequest: async () => ({ status: 'denied', reason: 'not-required' }),
    // Address fields get the real per-country lookup hooks (search-and-select, resolve-to-full,
    // and the optional map picker config — all scoped to the field's country).
    ...(field.type === 'address' ? {
      onAddressSearch: (query: string) => searchAddress(query, country),
      onAddressResolve: (placeId: string) => resolveAddress(placeId, country),
      onAddressMapConfig: () => (apiEnabled() ? api.address.mapConfig(country) : Promise.resolve({ configured: false })),
    } : {}),
    // Company fields get the per-country registry lookup (search-and-select), scoped to the field's
    // country — exactly like address, only the data point differs.
    ...(field.type === 'company' ? {
      onCompanySearch: (query: string) => searchCompanies(query, country),
    } : {}),
  }, { validationPatterns });
}

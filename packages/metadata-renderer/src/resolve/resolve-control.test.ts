import { describe, it, expect } from 'vitest';
import type {
  CatalogField,
  ValidationPattern,
  PermissionDecision,
  Provenance,
  Jurisdiction,
  LocaleContext,
} from '@anvaya/contracts';
import { resolveControl, deriveControlType } from './resolve-control';

const T = 1_600_000_000_000;
const baseRec = { isActive: true, status: 'active' as const, createdAt: T, updatedAt: T };

function field(over: Partial<CatalogField>): CatalogField {
  return {
    ...baseRec,
    id: 'f_x',
    entityId: 'e_person',
    name: 'x',
    displayName: 'X',
    dataType: 'string',
    nullable: true,
    isPrimaryKey: false,
    isForeignKey: false,
    classification: { securityLevel: 'personal', scope: 'family', category: 'primary', retention: 'lifetime', temporal: 'current' },
    isRequired: false,
    isReadOnly: false,
    criticality: 'low',
    search: { quickSearchable: false, advancedSearchable: false, quickView: false },
    ...over,
  };
}

const permissions: PermissionDecision = { canView: true, canEdit: true, canShare: false, canExport: false, requiresStepUp: false, requiredRevealMethod: 'none' };
const provenance: Provenance = { setBy: 'sys', setAt: T, verificationState: 'verified', assuranceLevel: 0.8 };
const jurisdiction: Jurisdiction = { code: 'UK', privacyRegime: 'UK_GDPR', defaultRetention: 'lifetime' };
const localeContext: LocaleContext = { locale: 'en-GB', direction: 'ltr' };

function input(over: Partial<Parameters<typeof resolveControl>[1]> = {}) {
  return {
    permissions,
    value: 'v',
    displayValue: 'v',
    provenance,
    jurisdiction,
    localeContext,
    onAudit: () => {},
    onRevealRequest: async () => ({ status: 'denied', reason: 'demo' }) as const,
    ...over,
  };
}

describe('resolveControl — CatalogField → ControlContract mapping', () => {
  it('maps identity/label/classification/readOnly from field metadata', () => {
    const c = resolveControl(field({ name: 'mobile', displayName: 'Mobile', isReadOnly: true }), input());
    expect(c.fieldName).toBe('mobile');
    expect(c.label).toBe('Mobile');
    expect(c.classification.securityLevel).toBe('personal');
    expect(c.readOnly).toBe(true); // from isReadOnly
  });

  it('readOnly also reflects the server permission (no edit)', () => {
    const c = resolveControl(field({}), input({ permissions: { ...permissions, canEdit: false } }));
    expect(c.readOnly).toBe(true);
  });

  it('controlType uses field.controlType, else derives from dataType', () => {
    expect(resolveControl(field({ controlType: 'secureText' }), input()).controlType).toBe('secureText');
    expect(resolveControl(field({ dataType: 'boolean' }), input()).controlType).toBe('toggle');
    expect(deriveControlType('date')).toBe('date');
    expect(deriveControlType('reference')).toBe('dropdown');
  });

  it('derives validation REQUIRED from isRequired and MAXLENGTH from dataLength', () => {
    const c = resolveControl(field({ isRequired: true, dataLength: 80 }), input());
    expect(c.validation.find((r) => r.required)).toBeTruthy();
    expect(c.validation.find((r) => r.maxLength === 80)).toBeTruthy();
  });

  it('derives validation REGEX from the field validationPattern (via ctx)', () => {
    const pattern: ValidationPattern = { ...baseRec, id: 'vp_pan', pattern: '^[A-Z]{5}[0-9]{4}[A-Z]$', title: 'PAN', jurisdictionCode: 'IN' };
    const c = resolveControl(field({ validationPatternId: 'vp_pan' }), input(), { validationPatterns: [pattern] });
    const rule = c.validation.find((r) => r.regex);
    expect(rule?.regex).toBe('^[A-Z]{5}[0-9]{4}[A-Z]$');
    expect(rule?.jurisdictionCode).toBe('IN');
  });

  it('derives date format from the field jurisdiction', () => {
    expect(resolveControl(field({ dataType: 'date', jurisdiction: 'US' }), input()).formatting.dateFormat).toBe('MM/DD/YYYY');
    expect(resolveControl(field({ dataType: 'date', jurisdiction: 'IN' }), input()).formatting.dateFormat).toBe('DD/MM/YYYY');
  });

  it('derives numeric precision from dataType (decimal/integer)', () => {
    expect(resolveControl(field({ dataType: 'decimal' }), input()).formatting.decimalPlaces).toBe(2);
    expect(resolveControl(field({ dataType: 'integer' }), input()).formatting.decimalPlaces).toBe(0);
  });

  it('maps the field jurisdiction onto the contract (overrides ambient)', () => {
    // field has no jurisdiction → ambient (UK) used
    expect(resolveControl(field({}), input()).jurisdiction.code).toBe('UK');
    // field jurisdiction IN → contract reflects IN
    expect(resolveControl(field({ jurisdiction: 'IN' }), input()).jurisdiction.code).toBe('IN');
  });

  it('maps fkEntityId to the reference target (and omits it otherwise)', () => {
    expect(resolveControl(field({ dataType: 'reference', isForeignKey: true, fkEntityId: 'e_org' }), input()).reference).toEqual({ entityId: 'e_org' });
    expect(resolveControl(field({}), input()).reference).toBeUndefined();
  });

  it('derives address manual-entry config centrally from the jurisdiction (IN on, UK/US off)', () => {
    const manual = (j: 'IN' | 'UK' | 'US') =>
      resolveControl(field({ controlType: 'address', jurisdiction: j }), input()).addressConfig?.allowManualEntry;
    expect(manual('IN')).toBe(true);
    expect(manual('UK')).toBe(false);
    expect(manual('US')).toBe(false);
    // non-address fields carry no address config
    expect(resolveControl(field({}), input()).addressConfig).toBeUndefined();
  });

  it('sets the field address binding (entity + field + record) for keys/updates', () => {
    const c = resolveControl(field({ id: 'f_mobile', entityId: 'e_person' }), input({ recordId: 'rec_1' }));
    expect(c.binding).toEqual({ entityId: 'e_person', fieldId: 'f_mobile', recordId: 'rec_1' });
  });

  it('resolves the label for the active locale (full tag → language → fallback)', () => {
    const f = field({ displayName: 'Mobile', displayNameI18n: { 'hi': 'मोबाइल', 'ta-IN': 'கைபேசி' } });
    expect(resolveControl(f, input({ localeContext: { locale: 'hi-IN', direction: 'ltr' } })).label).toBe('मोबाइल'); // hi-IN → hi
    expect(resolveControl(f, input({ localeContext: { locale: 'ta-IN', direction: 'ltr' } })).label).toBe('கைபேசி'); // exact
    expect(resolveControl(f, input({ localeContext: { locale: 'en-GB', direction: 'ltr' } })).label).toBe('Mobile'); // fallback
  });

  it('localizes the validation failure message from the pattern', () => {
    const pattern: ValidationPattern = { ...baseRec, id: 'vp', pattern: '^x$', description: 'Invalid', descriptionI18n: { hi: 'अमान्य' } };
    const c = resolveControl(field({ validationPatternId: 'vp' }), input({ localeContext: { locale: 'hi-IN', direction: 'ltr' } }), { validationPatterns: [pattern] });
    expect(c.validation.find((r) => r.regex)?.message).toBe('अमान्य');
  });

  it('resolves regional variation (postal code) from the central jurisdiction ruleset', () => {
    const postal = (j: 'IN' | 'UK' | 'US') => resolveControl(field({ fieldKind: 'postal_code', jurisdiction: j }), input());
    // label = country term, regex = country format — all from the central ruleset
    expect(postal('IN').label).toBe('PIN code');
    expect(postal('IN').validation.find((r) => r.regex)?.regex).toBe('^[1-9][0-9]{5}$');
    expect(postal('UK').label).toBe('Postcode');
    expect(postal('UK').validation.find((r) => r.regex)?.regex).toContain('[A-Z]');
    expect(postal('US').label).toBe('ZIP code');
    expect(postal('US').validation.find((r) => r.regex)?.regex).toBe('^[0-9]{5}(-[0-9]{4})?$');
  });

  it('currency formatting comes from the jurisdiction ruleset', () => {
    expect(resolveControl(field({ fieldKind: 'currency', jurisdiction: 'IN' }), input()).formatting.currencyCode).toBe('INR');
    expect(resolveControl(field({ fieldKind: 'currency', jurisdiction: 'US' }), input()).formatting.currencyCode).toBe('USD');
  });

  it('an explicit field validationPattern overrides the jurisdiction default', () => {
    const pattern: ValidationPattern = { ...baseRec, id: 'vp', pattern: '^OVERRIDE$', description: 'x' };
    const c = resolveControl(field({ fieldKind: 'postal_code', jurisdiction: 'IN', validationPatternId: 'vp' }), input(), { validationPatterns: [pattern] });
    expect(c.validation.find((r) => r.regex)?.regex).toBe('^OVERRIDE$');
  });

  it('masking defaults to redacted when canView is false', () => {
    const c = resolveControl(field({}), input({ permissions: { ...permissions, canView: false } }));
    expect(c.maskingState).toBe('redacted');
  });

  it('never lets the client upgrade permissions (passes server decision through)', () => {
    const c = resolveControl(field({}), input({ permissions: { ...permissions, canShare: true } }));
    expect(c.permissions.canShare).toBe(true); // exactly what the server said
  });
});

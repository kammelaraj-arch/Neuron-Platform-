import { describe, it, expect } from 'vitest';
import { resolveFieldPolicy } from './resolve-field-policy';
import type { ControlContract } from '@anvaya/contracts';

function makeContract(overrides: Partial<ControlContract>): ControlContract {
  const base: ControlContract = {
    fieldName: 'test_field',
    binding: { entityId: 'e_test', fieldId: 'f_test', recordId: 'r_test' },
    label: 'Test Field',
    controlType: 'text',
    value: 'hello',
    displayValue: 'hello',
    readOnly: false,
    maskingState: 'none',
    classification: {
      securityLevel: 'public',
      scope: 'family',
      category: 'primary',
      retention: 'long',
      temporal: 'current',
    },
    verificationState: 'unverified',
    assuranceLevel: 0,
    provenance: {
      setBy: 'test_actor',
      setAt: 1700000000000,
      verificationState: 'unverified',
      assuranceLevel: 0,
    },
    permissions: {
      canView: true,
      canEdit: true,
      canShare: false,
      canExport: false,
      requiresStepUp: false,
      requiredRevealMethod: 'none',
    },
    jurisdiction: {
      code: 'IN',
      privacyRegime: 'DPDP_2023',
      defaultRetention: 'long',
    },
    localeContext: {
      locale: 'en-IN',
      direction: 'ltr',
    },
    validation: [],
    visibilityRules: [],
    dependencies: [],
    formatting: {},
    onAudit: () => undefined,
    onRevealRequest: () => Promise.resolve({ status: 'denied', reason: 'test' }),
  };
  return { ...base, ...overrides };
}

describe('resolveFieldPolicy', () => {
  describe('visibility', () => {
    it('isVisible is true when canView is true', () => {
      const contract = makeContract({ permissions: { canView: true, canEdit: false, canShare: false, canExport: false, requiresStepUp: false, requiredRevealMethod: 'none' } });
      const policy = resolveFieldPolicy(contract);
      expect(policy.isVisible).toBe(true);
    });

    it('isVisible is false when canView is false', () => {
      const contract = makeContract({ permissions: { canView: false, canEdit: false, canShare: false, canExport: false, requiresStepUp: false, requiredRevealMethod: 'none' } });
      const policy = resolveFieldPolicy(contract);
      expect(policy.isVisible).toBe(false);
    });
  });

  describe('effectiveMasking', () => {
    it('uses server maskingState when canView is true', () => {
      const contract = makeContract({ maskingState: 'masked', permissions: { canView: true, canEdit: false, canShare: false, canExport: false, requiresStepUp: true, requiredRevealMethod: 'tap' } });
      const policy = resolveFieldPolicy(contract);
      expect(policy.effectiveMasking).toBe('masked');
    });

    it('overrides to redacted when canView is false, regardless of maskingState', () => {
      const contract = makeContract({ maskingState: 'none', permissions: { canView: false, canEdit: false, canShare: false, canExport: false, requiresStepUp: false, requiredRevealMethod: 'none' } });
      const policy = resolveFieldPolicy(contract);
      expect(policy.effectiveMasking).toBe('redacted');
    });

    it('effectiveMasking is none when maskingState is none and canView is true', () => {
      const contract = makeContract({ maskingState: 'none' });
      const policy = resolveFieldPolicy(contract);
      expect(policy.effectiveMasking).toBe('none');
    });
  });

  describe('sensitivity tier mapping', () => {
    it('maps public securityLevel to standard tier', () => {
      const contract = makeContract({ classification: { securityLevel: 'public', scope: 'family', category: 'primary', retention: 'long', temporal: 'current' } });
      const policy = resolveFieldPolicy(contract);
      expect(policy.tier).toBe('standard');
    });

    it('maps personal securityLevel to standard tier', () => {
      const contract = makeContract({ classification: { securityLevel: 'personal', scope: 'personal', category: 'primary', retention: 'lifetime', temporal: 'current' } });
      const policy = resolveFieldPolicy(contract);
      expect(policy.tier).toBe('standard');
    });

    it('maps confidential securityLevel to sensitive tier', () => {
      const contract = makeContract({ classification: { securityLevel: 'confidential', scope: 'personal', category: 'secondary', retention: 'long', temporal: 'current' } });
      const policy = resolveFieldPolicy(contract);
      expect(policy.tier).toBe('sensitive');
    });

    it('maps secret securityLevel to restricted tier', () => {
      const contract = makeContract({ classification: { securityLevel: 'secret', scope: 'personal', category: 'primary', retention: 'lifetime', temporal: 'current' } });
      const policy = resolveFieldPolicy(contract);
      expect(policy.tier).toBe('restricted');
    });

    it('maps sensitive securityLevel to restricted tier', () => {
      const contract = makeContract({ classification: { securityLevel: 'sensitive', scope: 'personal', category: 'primary', retention: 'lifetime', temporal: 'historic' } });
      const policy = resolveFieldPolicy(contract);
      expect(policy.tier).toBe('restricted');
    });
  });

  describe('permission passthrough', () => {
    it('passes through canEdit unchanged', () => {
      const contract = makeContract({ permissions: { canView: true, canEdit: true, canShare: true, canExport: true, requiresStepUp: false, requiredRevealMethod: 'none' } });
      const policy = resolveFieldPolicy(contract);
      expect(policy.canEdit).toBe(true);
      expect(policy.canShare).toBe(true);
      expect(policy.canExport).toBe(true);
    });

    it('passes through requiresStepUp and requiredRevealMethod', () => {
      const contract = makeContract({ permissions: { canView: true, canEdit: false, canShare: false, canExport: false, requiresStepUp: true, requiredRevealMethod: 'pin' } });
      const policy = resolveFieldPolicy(contract);
      expect(policy.requiresStepUp).toBe(true);
      expect(policy.requiredRevealMethod).toBe('pin');
    });

    it('does not upgrade permissions — canView false stays false', () => {
      const contract = makeContract({ permissions: { canView: false, canEdit: false, canShare: false, canExport: false, requiresStepUp: false, requiredRevealMethod: 'none' } });
      const policy = resolveFieldPolicy(contract);
      expect(policy.canView).toBe(false);
      expect(policy.canEdit).toBe(false);
    });
  });
});

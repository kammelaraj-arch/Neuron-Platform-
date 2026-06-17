import { describe, it, expect } from 'vitest';
import { validateField } from './validate-field';
import type { ValidationRule } from '@anvaya/contracts';

describe('validateField', () => {
  describe('required rules', () => {
    const requiredRule: ValidationRule = {
      ruleId: 'required',
      message: 'This field is required',
      severity: 'error',
      required: true,
    };

    it('fails for null value', () => {
      const results = validateField(null, [requiredRule]);
      expect(results[0]?.valid).toBe(false);
    });

    it('fails for undefined value', () => {
      const results = validateField(undefined, [requiredRule]);
      expect(results[0]?.valid).toBe(false);
    });

    it('fails for empty string', () => {
      const results = validateField('', [requiredRule]);
      expect(results[0]?.valid).toBe(false);
    });

    it('fails for whitespace-only string', () => {
      const results = validateField('   ', [requiredRule]);
      expect(results[0]?.valid).toBe(false);
    });

    it('passes for non-empty string', () => {
      const results = validateField('hello', [requiredRule]);
      expect(results[0]?.valid).toBe(true);
    });
  });

  describe('minLength rules', () => {
    const minLengthRule: ValidationRule = {
      ruleId: 'min_length',
      message: 'Too short',
      severity: 'error',
      minLength: 5,
    };

    it('fails when string is shorter than minLength', () => {
      const results = validateField('abc', [minLengthRule]);
      expect(results[0]?.valid).toBe(false);
    });

    it('passes when string equals minLength', () => {
      const results = validateField('abcde', [minLengthRule]);
      expect(results[0]?.valid).toBe(true);
    });

    it('passes when string exceeds minLength', () => {
      const results = validateField('abcdefgh', [minLengthRule]);
      expect(results[0]?.valid).toBe(true);
    });

    it('passes for null value (null is not validated against length)', () => {
      const results = validateField(null, [minLengthRule]);
      expect(results[0]?.valid).toBe(true);
    });
  });

  describe('maxLength rules', () => {
    const maxLengthRule: ValidationRule = {
      ruleId: 'max_length',
      message: 'Too long',
      severity: 'warning',
      maxLength: 10,
    };

    it('fails when string exceeds maxLength', () => {
      const results = validateField('this is too long string', [maxLengthRule]);
      expect(results[0]?.valid).toBe(false);
    });

    it('passes when string equals maxLength', () => {
      const results = validateField('1234567890', [maxLengthRule]);
      expect(results[0]?.valid).toBe(true);
    });

    it('passes when string is shorter than maxLength', () => {
      const results = validateField('hello', [maxLengthRule]);
      expect(results[0]?.valid).toBe(true);
    });
  });

  describe('regex rules', () => {
    const mobileRule: ValidationRule = {
      ruleId: 'mobile_in',
      message: 'Invalid Indian mobile number',
      severity: 'error',
      regex: '^[6-9]\\d{9}$',
    };

    it('passes for valid Indian mobile number', () => {
      const results = validateField('9876543210', [mobileRule]);
      expect(results[0]?.valid).toBe(true);
    });

    it('fails for number starting with 5', () => {
      const results = validateField('5876543210', [mobileRule]);
      expect(results[0]?.valid).toBe(false);
    });

    it('fails for short number', () => {
      const results = validateField('98765', [mobileRule]);
      expect(results[0]?.valid).toBe(false);
    });
  });

  describe('jurisdiction filtering', () => {
    const inRule: ValidationRule = {
      ruleId: 'in_mobile',
      message: 'India mobile format',
      severity: 'error',
      regex: '^[6-9]\\d{9}$',
      jurisdictionCode: 'IN',
    };

    it('evaluates IN rule when current jurisdiction is IN', () => {
      const results = validateField('5876543210', [inRule], 'IN');
      expect(results).toHaveLength(1);
      expect(results[0]?.valid).toBe(false);
    });

    it('skips IN rule when current jurisdiction is US', () => {
      const results = validateField('5876543210', [inRule], 'US');
      expect(results).toHaveLength(0);
    });

    it('evaluates all rules when no current jurisdiction provided', () => {
      const results = validateField('5876543210', [inRule]);
      expect(results).toHaveLength(1);
    });
  });

  describe('multiple rules', () => {
    it('returns a result for each applicable rule', () => {
      const rules: ValidationRule[] = [
        { ruleId: 'required', message: 'Required', severity: 'error', required: true },
        { ruleId: 'min', message: 'Too short', severity: 'error', minLength: 3 },
        { ruleId: 'max', message: 'Too long', severity: 'warning', maxLength: 20 },
      ];
      const results = validateField('hi', rules);
      expect(results).toHaveLength(3);
      expect(results.find((r) => r.ruleId === 'required')?.valid).toBe(true);
      expect(results.find((r) => r.ruleId === 'min')?.valid).toBe(false);
      expect(results.find((r) => r.ruleId === 'max')?.valid).toBe(true);
    });
  });

  describe('severity passthrough', () => {
    it('includes severity from the rule regardless of result', () => {
      const rule: ValidationRule = { ruleId: 'test', message: 'msg', severity: 'warning', minLength: 100 };
      const results = validateField('short', [rule]);
      expect(results[0]?.severity).toBe('warning');
    });
  });
});

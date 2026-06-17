import { describe, it, expect } from 'vitest';
import { formatFieldValue } from './format-field-value';
import type { FieldFormatting } from '@anvaya/contracts';

const noFormatting: FieldFormatting = {};

describe('formatFieldValue', () => {
  describe('null/undefined values', () => {
    it('returns empty string for null with no formatting', () => {
      expect(formatFieldValue(null, noFormatting, 'en-IN')).toBe('');
    });

    it('returns empty string for undefined with no formatting', () => {
      expect(formatFieldValue(undefined, noFormatting, 'en-IN')).toBe('');
    });

    it('returns placeholder mask for null with partialMask enabled', () => {
      const result = formatFieldValue(null, { partialMask: true, maskChar: '•' }, 'en-IN');
      expect(result).toMatch(/^•+$/);
      expect(result.length).toBeGreaterThan(0);
    });
  });

  describe('string values', () => {
    it('returns string as-is with no formatting', () => {
      expect(formatFieldValue('hello', noFormatting, 'en-IN')).toBe('hello');
    });

    it('masks all but last 4 chars with partialMask', () => {
      const result = formatFieldValue('1234567890', { partialMask: true, maskChar: '•' }, 'en-IN');
      expect(result).toBe('••••••7890');
    });

    it('uses custom maskChar', () => {
      const result = formatFieldValue('abcde12345', { partialMask: true, maskChar: '*' }, 'en-IN');
      expect(result).toBe('******2345');
    });

    it('masks entire short string (length <= 4)', () => {
      const result = formatFieldValue('1234', { partialMask: true, maskChar: '•' }, 'en-IN');
      expect(result).toBe('••••');
    });
  });

  describe('number values', () => {
    it('formats number with decimal places', () => {
      const result = formatFieldValue(1234.5, { decimalPlaces: 2 }, 'en-US');
      expect(result).toContain('1,234.50');
    });

    it('formats currency', () => {
      const result = formatFieldValue(1000, { currencyCode: 'INR' }, 'en-IN');
      expect(result).toContain('1,000');
    });

    it('falls back to String(value) on Intl error with invalid locale', () => {
      // Invalid locale should fall back gracefully
      const result = formatFieldValue(42, {}, 'invalid-locale-xx-XX');
      // Either formats or falls back — should not throw
      expect(typeof result).toBe('string');
    });
  });

  describe('Date values', () => {
    it('formats date with dateFormat pattern DD/MM/YYYY', () => {
      const date = new Date(2024, 0, 15); // Jan 15 2024
      const result = formatFieldValue(date, { dateFormat: 'DD/MM/YYYY' }, 'en-IN');
      expect(result).toBe('15/01/2024');
    });

    it('formats date with dateFormat pattern MM/DD/YYYY', () => {
      const date = new Date(2024, 0, 15);
      const result = formatFieldValue(date, { dateFormat: 'MM/DD/YYYY' }, 'en-US');
      expect(result).toBe('01/15/2024');
    });

    it('formats date with dateFormat pattern YYYY-MM-DD', () => {
      const date = new Date(2024, 5, 3); // June 3 2024
      const result = formatFieldValue(date, { dateFormat: 'YYYY-MM-DD' }, 'en-IN');
      expect(result).toBe('2024-06-03');
    });

    it('uses Intl.DateTimeFormat when no dateFormat provided', () => {
      const date = new Date(2024, 0, 15);
      const result = formatFieldValue(date, {}, 'en-GB');
      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThan(0);
    });
  });

  describe('boolean values', () => {
    it('formats true as "Yes"', () => {
      expect(formatFieldValue(true, noFormatting, 'en-IN')).toBe('Yes');
    });

    it('formats false as "No"', () => {
      expect(formatFieldValue(false, noFormatting, 'en-IN')).toBe('No');
    });
  });

  describe('fallback', () => {
    it('stringifies unknown value types', () => {
      expect(formatFieldValue({ custom: 'object' }, noFormatting, 'en-IN')).toBe('[object Object]');
    });
  });
});

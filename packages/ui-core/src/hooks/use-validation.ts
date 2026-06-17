import { useMemo } from 'react';
import type { ValidationResult, ValidationRule } from '@anvaya/contracts';
import type { JurisdictionCode } from '@anvaya/contracts';
import { validateField } from '../validation/validate-field';

/**
 * React hook that validates a field value against a set of rules.
 * Memoized — only re-validates when value, rules, or jurisdiction changes.
 */
export function useValidation(
  value: unknown,
  rules: ValidationRule[],
  jurisdictionCode?: JurisdictionCode,
): ValidationResult[] {
  return useMemo(
    () => validateField(value, rules, jurisdictionCode),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [value, rules, jurisdictionCode],
  );
}

/**
 * Convenience: returns true if all results are valid (or no rules).
 */
export function useIsValid(
  value: unknown,
  rules: ValidationRule[],
  jurisdictionCode?: JurisdictionCode,
): boolean {
  const results = useValidation(value, rules, jurisdictionCode);
  return results.every((r) => r.valid);
}

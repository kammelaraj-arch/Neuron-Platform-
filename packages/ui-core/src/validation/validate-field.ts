import type { ValidationRule, ValidationResult } from '@anvaya/contracts';
import type { JurisdictionCode } from '@anvaya/contracts';

/**
 * Validates a field value against an array of ValidationRules.
 * Returns one ValidationResult per rule (includes both passing and failing results).
 *
 * Rules with a jurisdictionCode are only evaluated if the current jurisdiction matches.
 */
export function validateField(
  value: unknown,
  rules: ValidationRule[],
  currentJurisdictionCode?: JurisdictionCode,
): ValidationResult[] {
  return rules
    .filter((rule) => {
      // Skip jurisdiction-specific rules if they don't match the current jurisdiction
      if (rule.jurisdictionCode && currentJurisdictionCode) {
        return rule.jurisdictionCode === currentJurisdictionCode;
      }
      // If no jurisdiction filter on rule, always evaluate
      // If no current jurisdiction provided, evaluate all rules
      return true;
    })
    .map((rule) => evaluateRule(value, rule));
}

function evaluateRule(value: unknown, rule: ValidationRule): ValidationResult {
  // required check
  if (rule.required) {
    const isEmpty =
      value === null ||
      value === undefined ||
      (typeof value === 'string' && value.trim() === '');
    if (isEmpty) {
      return { ruleId: rule.ruleId, valid: false, severity: rule.severity, message: rule.message };
    }
  }

  // If value is null/undefined and not required, remaining rules don't apply
  if (value === null || value === undefined) {
    return { ruleId: rule.ruleId, valid: true, severity: rule.severity, message: rule.message };
  }

  const strValue = typeof value === 'string' ? value : String(value);

  // minLength check
  if (rule.minLength !== undefined && strValue.length < rule.minLength) {
    return { ruleId: rule.ruleId, valid: false, severity: rule.severity, message: rule.message };
  }

  // maxLength check
  if (rule.maxLength !== undefined && strValue.length > rule.maxLength) {
    return { ruleId: rule.ruleId, valid: false, severity: rule.severity, message: rule.message };
  }

  // regex check
  if (rule.regex) {
    const pattern = new RegExp(rule.regex);
    if (!pattern.test(strValue)) {
      return { ruleId: rule.ruleId, valid: false, severity: rule.severity, message: rule.message };
    }
  }

  return { ruleId: rule.ruleId, valid: true, severity: rule.severity, message: rule.message };
}

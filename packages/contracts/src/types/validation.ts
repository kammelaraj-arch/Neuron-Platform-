export const ValidationSeverity = {
  error: 'error',
  warning: 'warning',
  info: 'info',
} as const;
export type ValidationSeverity = (typeof ValidationSeverity)[keyof typeof ValidationSeverity];

export interface ValidationRule {
  ruleId: string;
  message: string; // pre-localized by server
  severity: ValidationSeverity;
  regex?: string;
  minLength?: number;
  maxLength?: number;
  required?: boolean;
  jurisdictionCode?: string; // rule applies only in this jurisdiction
}

export interface ValidationResult {
  ruleId: string;
  valid: boolean;
  severity: ValidationSeverity;
  message: string;
}

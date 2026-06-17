import { useMemo } from 'react';
import type { FieldFormatting, Locale } from '@anvaya/contracts';
import { formatFieldValue } from '../formatting/format-field-value';

/**
 * React hook that formats a field value for display.
 * Memoized — only re-formats when value, formatting config, or locale changes.
 */
export function useFormatting(
  value: unknown,
  formatting: FieldFormatting,
  locale: Locale,
): string {
  return useMemo(
    () => formatFieldValue(value, formatting, locale),
    [value, formatting, locale],
  );
}

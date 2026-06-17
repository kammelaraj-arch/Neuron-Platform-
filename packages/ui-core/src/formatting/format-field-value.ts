import type { FieldFormatting } from '@anvaya/contracts';
import type { Locale } from '@anvaya/contracts';

/**
 * Formats a field value for display.
 * Returns the formatted string, or a masked/empty representation if value is null/undefined.
 *
 * The server pre-formats most values (displayValue), but this utility handles
 * client-side re-formatting needs (e.g., locale-switching, partial mask display).
 */
export function formatFieldValue(
  value: unknown,
  formatting: FieldFormatting,
  locale: Locale,
): string {
  if (value === null || value === undefined) {
    if (formatting.partialMask) {
      return formatMasked('', formatting);
    }
    return '';
  }

  if (typeof value === 'string') {
    if (formatting.partialMask) {
      return formatMasked(value, formatting);
    }
    return value;
  }

  if (typeof value === 'number') {
    return formatNumber(value, formatting, locale);
  }

  if (value instanceof Date) {
    return formatDate(value, formatting, locale);
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  // Fallback: stringify
  return String(value);
}

function formatMasked(value: string, formatting: FieldFormatting): string {
  const maskChar = formatting.maskChar ?? '•';
  if (!value) {
    return maskChar.repeat(8); // placeholder mask for unknown length
  }
  // Show last 4 characters unmasked, mask the rest
  if (value.length <= 4) {
    return maskChar.repeat(value.length);
  }
  const visible = value.slice(-4);
  const masked = maskChar.repeat(value.length - 4);
  return `${masked}${visible}`;
}

function formatNumber(value: number, formatting: FieldFormatting, locale: Locale): string {
  const options: Intl.NumberFormatOptions = {};

  if (formatting.decimalPlaces !== undefined) {
    options.minimumFractionDigits = formatting.decimalPlaces;
    options.maximumFractionDigits = formatting.decimalPlaces;
  }

  if (formatting.currencyCode) {
    options.style = 'currency';
    options.currency = formatting.currencyCode;
  }

  try {
    return new Intl.NumberFormat(locale, options).format(value);
  } catch {
    return String(value);
  }
}

function formatDate(value: Date, formatting: FieldFormatting, locale: Locale): string {
  if (formatting.dateFormat) {
    // Simple token-based formatting (DD/MM/YYYY, MM/DD/YYYY, YYYY-MM-DD)
    const day = String(value.getDate()).padStart(2, '0');
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const year = String(value.getFullYear());
    return formatting.dateFormat
      .replace('DD', day)
      .replace('MM', month)
      .replace('YYYY', year);
  }

  try {
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(value);
  } catch {
    return value.toISOString().slice(0, 10);
  }
}

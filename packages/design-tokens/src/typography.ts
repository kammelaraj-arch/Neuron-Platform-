/**
 * Typography tokens for Anvaya.
 * Multi-script support: Latin, Devanagari, Bengali, Tamil, Arabic (RTL).
 */

export const fontFamilies = {
  /** Primary sans-serif: Latin-optimised with broad Unicode coverage */
  sans: [
    'Inter',
    'system-ui',
    '-apple-system',
    'BlinkMacSystemFont',
    'Segoe UI',
    'sans-serif',
  ].join(', '),

  /** Devanagari script (Hindi, Marathi, Sanskrit) */
  devanagari: ['Noto Sans Devanagari', 'Inter', 'system-ui', 'sans-serif'].join(', '),

  /** Bengali script */
  bengali: ['Noto Sans Bengali', 'Inter', 'system-ui', 'sans-serif'].join(', '),

  /** Tamil script */
  tamil: ['Noto Sans Tamil', 'Inter', 'system-ui', 'sans-serif'].join(', '),

  /** Arabic script (Urdu, Arabic — RTL) */
  arabic: ['Noto Sans Arabic', 'system-ui', 'sans-serif'].join(', '),

  /** Monospace for code/IDs */
  mono: [
    'JetBrains Mono',
    'Fira Code',
    'Cascadia Code',
    'Consolas',
    'monospace',
  ].join(', '),
} as const;

export type FontFamily = keyof typeof fontFamilies;

/** Type scale (rem-based) */
export const typeScale = {
  xs: '0.75rem', // 12px
  sm: '0.875rem', // 14px
  base: '1rem', // 16px
  lg: '1.125rem', // 18px
  xl: '1.25rem', // 20px
  '2xl': '1.5rem', // 24px
  '3xl': '1.875rem', // 30px
  '4xl': '2.25rem', // 36px
} as const;

export type TypeScale = keyof typeof typeScale;

export const fontWeights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export type FontWeight = keyof typeof fontWeights;

export const lineHeights = {
  tight: '1.25',
  normal: '1.5',
  relaxed: '1.75',
} as const;

export type LineHeight = keyof typeof lineHeights;

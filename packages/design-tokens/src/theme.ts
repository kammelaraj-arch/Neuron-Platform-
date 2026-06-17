import { colors } from './colors';
import { sensitivityTierConfig, securityLevelToTier } from './sensitivity-palette';
import { fontFamilies, typeScale, fontWeights, lineHeights } from './typography';
import { spacing } from './spacing';
import { breakpoints } from './breakpoints';
import { shadows } from './shadows';

/**
 * AnvayaTheme — the single combined token object.
 * Import this when you need all tokens in one place (e.g. vanilla-extract theme contract).
 */
export const AnvayaTheme = {
  colors,
  sensitivityTierConfig,
  securityLevelToTier,
  typography: {
    fontFamilies,
    typeScale,
    fontWeights,
    lineHeights,
  },
  spacing,
  breakpoints,
  shadows,
} as const;

export type AnvayaTheme = typeof AnvayaTheme;

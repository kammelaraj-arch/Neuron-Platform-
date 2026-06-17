/**
 * Breakpoints for Anvaya responsive design.
 * Mobile-first: values represent the minimum viewport width.
 */
export const breakpoints = {
  /** Mobile (< 640px — no breakpoint, this is the default) */
  sm: '640px',
  /** Tablet */
  md: '768px',
  /** Small desktop */
  lg: '1024px',
  /** Desktop */
  xl: '1280px',
  /** Wide desktop */
  '2xl': '1536px',
} as const;

export type Breakpoint = keyof typeof breakpoints;
export type BreakpointValue = (typeof breakpoints)[Breakpoint];

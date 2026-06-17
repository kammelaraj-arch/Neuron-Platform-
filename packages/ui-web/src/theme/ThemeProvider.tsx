import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { AnvayaTheme } from '@anvaya/design-tokens';

// TS-object theme (no CSS-var build step — see design-tokens resolved decision).
// vanilla-extract can layer on later without changing this contract.
const ThemeContext = createContext<AnvayaTheme>(AnvayaTheme);

export interface ThemeProviderProps {
  theme?: AnvayaTheme;
  children: ReactNode;
}

export function ThemeProvider({ theme = AnvayaTheme, children }: ThemeProviderProps) {
  return (
    <ThemeContext.Provider value={theme}>
      <div
        style={{
          fontFamily: theme.typography.fontFamilies.sans,
          color: theme.colors.neutral900,
        }}
      >
        {children}
      </div>
    </ThemeContext.Provider>
  );
}

export function useTheme(): AnvayaTheme {
  return useContext(ThemeContext);
}

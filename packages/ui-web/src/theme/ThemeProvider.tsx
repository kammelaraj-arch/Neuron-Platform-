'use client';

import { createContext, useContext, useEffect } from 'react';
import type { ReactNode } from 'react';
import { AnvayaTheme } from '@anvaya/design-tokens';

// TS-object theme (no CSS-var build step — see design-tokens resolved decision).
const ThemeContext = createContext<AnvayaTheme>(AnvayaTheme);

export interface ThemeProviderProps {
  theme?: AnvayaTheme;
  children: ReactNode;
}

// One sleek, iOS-grade control stylesheet, injected once. Provides focus rings, smooth
// transitions, iOS toggle switches, pill buttons, segmented controls and soft-shadow
// cards — the premium look across the whole control library.
const STYLE_ID = 'anvaya-control-styles';
const CONTROL_CSS = `
.anv-scope{font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','SF Pro Display','Inter','Segoe UI',sans-serif;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;color:#1C1C1E;}
.anv-input,.anv-select{width:100%;box-sizing:border-box;font-size:15px;line-height:1.3;padding:10px 12px;border:1px solid #E3E6EB;border-radius:11px;background:#fff;color:#1C1C1E;transition:border-color .15s ease,box-shadow .15s ease,background .15s ease;outline:none;}
.anv-select{-webkit-appearance:none;appearance:none;padding-right:34px;}
.anv-input::placeholder{color:#AEB4BE;}
.anv-input:hover,.anv-select:hover{border-color:#C8CDD6;}
.anv-input:focus,.anv-select:focus{border-color:#0A84FF;box-shadow:0 0 0 4px rgba(10,132,255,.15);}
.anv-input:disabled,.anv-select:disabled{background:#F5F6F8;color:#9098A4;cursor:not-allowed;}
.anv-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;font-size:14px;font-weight:600;padding:9px 14px;border-radius:10px;border:1px solid #E3E6EB;background:#fff;color:#1C1C1E;cursor:pointer;transition:background .15s ease,transform .06s ease,box-shadow .15s ease;white-space:nowrap;}
.anv-btn:hover{background:#F5F6F8;}
.anv-btn:active{transform:scale(.97);}
.anv-btn:disabled{opacity:.45;cursor:default;}
.anv-btn-primary{background:#0A84FF;border-color:#0A84FF;color:#fff;}
.anv-btn-primary:hover{background:#0671e0;}
.anv-switch{position:relative;display:inline-block;width:46px;height:28px;flex:0 0 auto;}
.anv-switch input{position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer;z-index:1;}
.anv-switch .track{position:absolute;inset:0;background:#E3E6EB;border-radius:999px;transition:background .2s ease;}
.anv-switch .knob{position:absolute;top:3px;left:3px;width:22px;height:22px;background:#fff;border-radius:50%;box-shadow:0 1px 3px rgba(0,0,0,.28);transition:transform .2s ease;}
.anv-switch input:checked ~ .track{background:#34C759;}
.anv-switch input:checked ~ .knob{transform:translateX(18px);}
.anv-card{background:#fff;border:1px solid #ECEEF2;border-radius:16px;box-shadow:0 1px 2px rgba(16,24,40,.04),0 8px 24px rgba(16,24,40,.06);}
.anv-seg{display:inline-flex;background:#F1F2F5;border-radius:10px;padding:3px;gap:2px;}
.anv-seg button{border:none;background:transparent;font-size:13px;font-weight:600;padding:6px 12px;border-radius:8px;cursor:pointer;color:#3A3F47;transition:background .15s ease;}
.anv-seg button[aria-pressed="true"]{background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.12);color:#0A84FF;}
.anv-radio{display:inline-flex;align-items:center;gap:7px;font-size:14px;color:#1C1C1E;cursor:pointer;}
.anv-radio input,.anv-check input{accent-color:#0A84FF;width:18px;height:18px;cursor:pointer;}
.anv-drop{border:1.5px dashed #D4D9E0;border-radius:12px;padding:16px;display:flex;align-items:center;gap:10px;color:#6B7280;font-size:13.5px;cursor:pointer;background:#FBFCFD;transition:border-color .15s ease,background .15s ease;}
.anv-drop:hover{border-color:#0A84FF;background:#F5F9FF;}
`;

export function ThemeProvider({ theme = AnvayaTheme, children }: ThemeProviderProps) {
  useEffect(() => {
    if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
    const el = document.createElement('style');
    el.id = STYLE_ID;
    el.textContent = CONTROL_CSS;
    document.head.appendChild(el);
  }, []);

  return (
    <ThemeContext.Provider value={theme}>
      <div className="anv-scope" style={{ fontFamily: theme.typography.fontFamilies.sans, color: theme.colors.neutral900 }}>
        {children}
      </div>
    </ThemeContext.Provider>
  );
}

export function useTheme(): AnvayaTheme {
  return useContext(ThemeContext);
}

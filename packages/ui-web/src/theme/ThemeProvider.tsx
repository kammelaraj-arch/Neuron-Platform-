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
.anv-input,.anv-select{width:100%;box-sizing:border-box;font-size:15px;line-height:1.3;padding:11px 13px;border:1px solid #E3E6EB;border-radius:12px;background:#fff;color:#1C1C1E;transition:border-color .15s ease,box-shadow .15s ease,background .15s ease;outline:none;box-shadow:0 1px 1px rgba(16,24,40,.03);}
.anv-select{-webkit-appearance:none;appearance:none;padding-right:36px;background-image:linear-gradient(180deg,#fff,#FCFCFD);}
.anv-input::placeholder{color:#AEB4BE;}
.anv-input:hover,.anv-select:hover{border-color:#C8CDD6;}
.anv-input:focus,.anv-select:focus{border-color:#0A84FF;box-shadow:0 0 0 4px rgba(10,132,255,.16),0 1px 2px rgba(16,24,40,.06);}
.anv-input:disabled,.anv-select:disabled{background:#F5F6F8;color:#9098A4;cursor:not-allowed;box-shadow:none;}
.anv-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;font-size:14px;font-weight:600;padding:10px 15px;border-radius:11px;border:1px solid #E3E6EB;background:linear-gradient(180deg,#fff,#F7F8FA);color:#1C1C1E;cursor:pointer;transition:background .15s ease,transform .06s ease,box-shadow .15s ease,border-color .15s ease;white-space:nowrap;box-shadow:0 1px 1.5px rgba(16,24,40,.05);}
.anv-btn:hover{background:linear-gradient(180deg,#F7F8FA,#EEF0F3);border-color:#D4D9E0;}
.anv-btn:active{transform:scale(.97);}
.anv-btn:disabled{opacity:.45;cursor:default;box-shadow:none;}
.anv-btn-primary{background:linear-gradient(180deg,#2B95FF,#0A84FF);border-color:#0A84FF;color:#fff;box-shadow:0 1px 2px rgba(10,132,255,.35),inset 0 1px 0 rgba(255,255,255,.25);}
.anv-btn-primary:hover{background:linear-gradient(180deg,#1F8AFA,#0671e0);border-color:#0671e0;}
.anv-switch{position:relative;display:inline-block;width:48px;height:29px;flex:0 0 auto;}
.anv-switch input{position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer;z-index:1;}
.anv-switch .track{position:absolute;inset:0;background:#E3E6EB;border-radius:999px;transition:background .25s ease;box-shadow:inset 0 1px 2px rgba(16,24,40,.12);}
.anv-switch .knob{position:absolute;top:3px;left:3px;width:23px;height:23px;background:#fff;border-radius:50%;box-shadow:0 1px 3px rgba(0,0,0,.3),0 0 0 .5px rgba(0,0,0,.04);transition:transform .25s cubic-bezier(.4,0,.2,1);}
.anv-switch input:checked ~ .track{background:#34C759;}
.anv-switch input:checked ~ .knob{transform:translateX(19px);}
.anv-switch input:focus-visible ~ .track{box-shadow:0 0 0 4px rgba(10,132,255,.2);}
.anv-card{background:#fff;border:1px solid #ECEEF2;border-radius:16px;box-shadow:0 1px 2px rgba(16,24,40,.04),0 8px 24px rgba(16,24,40,.06);}
.anv-field-card{position:relative;background:linear-gradient(180deg,#fff,#FCFDFE);border:1px solid #ECEEF2;border-radius:18px;padding:18px 20px 18px 22px;box-shadow:0 1px 2px rgba(16,24,40,.04),0 10px 28px rgba(16,24,40,.05);transition:box-shadow .2s ease,transform .2s ease,border-color .2s ease;overflow:hidden;}
.anv-field-card::before{content:'';position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--anv-accent,#0A84FF);opacity:.9;}
.anv-field-card:hover{box-shadow:0 2px 6px rgba(16,24,40,.06),0 18px 44px rgba(16,24,40,.10);transform:translateY(-1px);border-color:#E1E5EC;}
.anv-tier{display:inline-flex;align-items:center;gap:4px;font-size:10.5px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;padding:3px 9px;border-radius:999px;line-height:1;}
.anv-tier-standard{background:#E6F4EA;color:#1B7A3D;}
.anv-tier-sensitive{background:#FCEFD6;color:#9A6700;}
.anv-tier-restricted{background:#FBE3E3;color:#B11F1F;}
.anv-verified{display:inline-flex;align-items:center;gap:3px;font-size:11px;font-weight:600;color:#1B7A3D;}
.anv-meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
.anv-meta .chip{font-size:10.5px;line-height:1.4;background:#F1F2F5;color:#5B6472;border-radius:6px;padding:2px 7px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;}
.anv-seg{display:inline-flex;background:#F1F2F5;border-radius:11px;padding:3px;gap:2px;box-shadow:inset 0 1px 2px rgba(16,24,40,.06);}
.anv-seg button{border:none;background:transparent;font-size:13px;font-weight:600;padding:7px 13px;border-radius:9px;cursor:pointer;color:#3A3F47;transition:background .15s ease,box-shadow .15s ease,color .15s ease;}
.anv-seg button[aria-pressed="true"]{background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.12),0 0 0 .5px rgba(0,0,0,.03);color:#0A84FF;}
.anv-radio{display:inline-flex;align-items:center;gap:7px;font-size:14px;color:#1C1C1E;cursor:pointer;}
.anv-radio input,.anv-check input{accent-color:#0A84FF;width:18px;height:18px;cursor:pointer;}
.anv-drop{border:1.5px dashed #D4D9E0;border-radius:13px;padding:18px;display:flex;align-items:center;gap:10px;color:#6B7280;font-size:13.5px;cursor:pointer;background:linear-gradient(180deg,#FBFCFD,#F6F8FB);transition:border-color .15s ease,background .15s ease,box-shadow .15s ease;}
.anv-drop:hover{border-color:#0A84FF;background:#F2F8FF;box-shadow:0 0 0 4px rgba(10,132,255,.08);}
.anv-grid-wrap{border:1px solid #ECEEF2;border-radius:16px;overflow:hidden;background:#fff;box-shadow:0 1px 2px rgba(16,24,40,.04),0 10px 28px rgba(16,24,40,.05);}
.anv-grid-bar{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid #ECEEF2;flex-wrap:wrap;background:linear-gradient(180deg,#FCFDFE,#F8FAFC);}
.anv-grid-search{display:inline-flex;align-items:center;gap:8px;flex:1;min-width:170px;background:#fff;border:1px solid #E3E6EB;border-radius:11px;padding:8px 12px;transition:border-color .15s,box-shadow .15s;box-shadow:0 1px 1px rgba(16,24,40,.03);}
.anv-grid-search:focus-within{border-color:#0A84FF;box-shadow:0 0 0 4px rgba(10,132,255,.14);}
.anv-grid-search input{border:none;outline:none;background:transparent;font-size:14px;flex:1;color:#1C1C1E;min-width:0;}
.anv-grid{width:100%;border-collapse:collapse;font-size:13.5px;}
.anv-grid thead th{background:#F4F6F9;color:#5B6472;font-weight:600;border-bottom:1px solid #E6E9EF;white-space:nowrap;}
.anv-grid tbody td{border-bottom:1px solid #F1F3F6;color:#1C2433;}
.anv-grid tbody tr:last-child td{border-bottom:none;}
.anv-grid tbody tr:nth-child(even){background:#FAFBFC;}
.anv-grid tbody tr:hover{background:#F2F8FF;}
.anv-grid tbody tr[data-selected="true"]{background:#EAF4FF;}
.anv-grid-card{border:1px solid #ECEEF2;border-radius:14px;padding:14px;background:linear-gradient(180deg,#fff,#FCFDFE);box-shadow:0 1px 2px rgba(16,24,40,.04);transition:box-shadow .2s,transform .2s,border-color .2s;}
.anv-grid-card:hover{box-shadow:0 2px 6px rgba(16,24,40,.06),0 12px 30px rgba(16,24,40,.08);transform:translateY(-1px);}
.anv-grid-card[data-selected="true"]{border-color:#0A84FF;box-shadow:0 0 0 3px rgba(10,132,255,.12);}
.anv-pager{display:flex;align-items:center;justify-content:center;gap:6px;padding:14px;border-top:1px solid #ECEEF2;flex-wrap:wrap;background:linear-gradient(180deg,#FCFDFE,#F8FAFC);}
.anv-page{display:inline-flex;align-items:center;justify-content:center;min-width:36px;height:36px;padding:0 9px;border-radius:10px;border:1px solid #E3E6EB;background:#fff;color:#3A465F;font-size:13px;font-weight:600;cursor:pointer;transition:background .15s,border-color .15s,color .15s;}
.anv-page:hover:not(:disabled):not(.anv-page-active){background:#F2F8FF;border-color:#BBD9FF;}
.anv-page:disabled{opacity:.4;cursor:default;}
.anv-page-active{background:linear-gradient(180deg,#2B95FF,#0A84FF);border-color:#0A84FF;color:#fff;box-shadow:0 1px 2px rgba(10,132,255,.35);cursor:default;}
.anv-page-dots{min-width:22px;text-align:center;color:#9098A4;font-weight:600;}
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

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
.anv-iconbtn{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;flex:0 0 34px;border:1px solid #E3E6EB;border-radius:10px;background:#fff;color:#667085;cursor:pointer;transition:background .12s ease,border-color .12s ease,color .12s ease;}
.anv-iconbtn:hover{background:#F4F6FA;border-color:#D4D9E0;}
.anv-seg{display:inline-flex;gap:2px;background:#F1F4F9;border-radius:11px;padding:3px;}
.anv-seg-tab{display:inline-flex;align-items:center;gap:6px;border:none;background:transparent;border-radius:8px;font-size:13px;font-weight:600;color:#5B6472;padding:7px 14px;cursor:pointer;transition:background .12s ease,color .12s ease;}
.anv-seg-tab.on{background:#fff;color:#0A84FF;box-shadow:0 1px 3px rgba(16,24,40,.12);}
.anv-seg-count{font-size:11px;color:#98A2B3;}
.anv-seg-tab.on .anv-seg-count{color:#0A84FF;}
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
.anv-rte{border:1px solid #E3E6EB;border-radius:12px;overflow:hidden;background:#fff;box-shadow:0 1px 1px rgba(16,24,40,.03);}
.anv-rte-bar{display:flex;gap:2px;padding:6px;border-bottom:1px solid #ECEEF2;background:#F7F8FA;}
.anv-rte-bar button{min-width:30px;height:28px;padding:0 8px;border:none;background:transparent;border-radius:7px;cursor:pointer;font-size:14px;color:#3A3F47;display:inline-flex;align-items:center;justify-content:center;transition:background .12s ease;}
.anv-rte-bar button:hover{background:#E7ECF2;}
.anv-rte-area{min-height:96px;padding:10px 12px;font-size:15px;line-height:1.55;outline:none;color:#1C1C1E;}
.anv-rte-area:focus{box-shadow:inset 0 0 0 2px rgba(10,132,255,.18);}
.anv-rte-area ul{margin:4px 0;padding-left:22px;}
.anv-rte-view{font-size:15px;line-height:1.55;color:#1C1C1E;}
.anv-rte-view ul{margin:4px 0;padding-left:22px;}
.anv-grid-wrap{--g-surface:#fff;--g-header:#F4F6F9;--g-border:#ECEEF2;--g-line:#F1F3F6;--g-text:#1C2433;--g-dim:#5B6472;--g-alt:#FAFBFC;--g-hover:#EFF5FE;--g-sel:#E6F1FF;--g-accent:#0A84FF;--g-accent2:#2B95FF;border:1px solid var(--g-border);border-radius:16px;overflow:hidden;background:var(--g-surface);color:var(--g-text);box-shadow:0 1px 2px rgba(16,24,40,.04),0 10px 28px rgba(16,24,40,.06);}
.anv-grid-bar{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--g-border);flex-wrap:wrap;background:var(--g-header);}
.anv-grid-search{display:inline-flex;align-items:center;gap:8px;flex:1;min-width:170px;background:var(--g-surface);border:1px solid var(--g-border);border-radius:11px;padding:8px 12px;transition:border-color .15s,box-shadow .15s;}
.anv-grid-search:focus-within{border-color:var(--g-accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--g-accent) 16%,transparent);}
.anv-grid-search input{border:none;outline:none;background:transparent;font-size:14px;flex:1;color:var(--g-text);min-width:0;}
.anv-grid-search input::placeholder{color:var(--g-dim);}
.anv-grid{width:100%;border-collapse:collapse;font-size:13.5px;color:var(--g-text);}
.anv-grid thead th{background:var(--g-header);color:var(--g-dim);font-weight:600;border-bottom:1px solid var(--g-border);white-space:nowrap;}
.anv-grid tbody td{border-bottom:1px solid var(--g-line);color:var(--g-text);}
.anv-grid tbody tr:last-child td{border-bottom:none;}
.anv-grid tbody tr:nth-child(even){background:var(--g-alt);}
.anv-grid tbody tr:hover{background:var(--g-hover);}
.anv-grid tbody tr[data-selected="true"]{background:var(--g-sel);}
.anv-grid tfoot td{background:var(--g-header);border-top:2px solid var(--g-border);font-weight:700;color:var(--g-text);white-space:nowrap;}
.anv-grid-card{border:1px solid var(--g-border);border-radius:14px;padding:14px;background:var(--g-surface);color:var(--g-text);box-shadow:0 1px 2px rgba(16,24,40,.04);transition:box-shadow .2s,transform .2s,border-color .2s;}
.anv-grid-card:hover{box-shadow:0 2px 6px rgba(16,24,40,.06),0 12px 30px rgba(16,24,40,.08);transform:translateY(-1px);}
.anv-grid-card[data-selected="true"]{border-color:var(--g-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--g-accent) 14%,transparent);}
.anv-pager{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px;border-top:1px solid var(--g-border);flex-wrap:wrap;background:var(--g-header);}
.anv-page{display:inline-flex;align-items:center;justify-content:center;min-width:34px;height:34px;padding:0 9px;border-radius:9px;border:1px solid var(--g-border);background:var(--g-surface);color:var(--g-text);font-size:13px;font-weight:600;cursor:pointer;transition:background .15s,border-color .15s,color .15s;}
.anv-page:hover:not(:disabled):not(.anv-page-active){background:var(--g-hover);border-color:var(--g-accent);}
.anv-page:disabled{opacity:.4;cursor:default;}
.anv-page-active{background:linear-gradient(180deg,var(--g-accent2),var(--g-accent));border-color:var(--g-accent);color:#fff;box-shadow:0 1px 2px color-mix(in srgb,var(--g-accent) 40%,transparent);cursor:default;}
.anv-page-dots{min-width:18px;text-align:center;color:var(--g-dim);font-weight:600;}
.anv-grid-meta{font-size:12.5px;color:var(--g-dim);font-weight:500;display:inline-flex;align-items:center;gap:6px;}
.anv-grid-pagesize{font-size:13px;color:var(--g-text);background:var(--g-surface);border:1px solid var(--g-border);border-radius:9px;padding:6px 26px 6px 9px;cursor:pointer;-webkit-appearance:none;appearance:none;background-image:linear-gradient(45deg,transparent 50%,var(--g-dim) 50%),linear-gradient(135deg,var(--g-dim) 50%,transparent 50%);background-position:calc(100% - 14px) 14px,calc(100% - 9px) 14px;background-size:5px 5px,5px 5px;background-repeat:no-repeat;}
.anv-pill{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px;white-space:nowrap;}
.anv-pill .dot{width:7px;height:7px;border-radius:50%;background:currentColor;flex:0 0 auto;}
.anv-heat{display:inline-block;min-width:62px;text-align:right;padding:3px 9px;border-radius:7px;font-variant-numeric:tabular-nums;font-weight:600;}
.anv-bar{display:inline-flex;align-items:center;gap:8px;min-width:120px;}
.anv-bar .track{position:relative;flex:1;height:7px;border-radius:999px;background:color-mix(in srgb,var(--g-accent) 16%,transparent);overflow:hidden;}
.anv-bar .fill{position:absolute;inset:0 auto 0 0;border-radius:999px;background:linear-gradient(90deg,var(--g-accent2),var(--g-accent));}
.anv-bar .pct{font-size:12px;font-variant-numeric:tabular-nums;color:var(--g-dim);min-width:34px;text-align:right;}
.anv-trend{display:inline-flex;align-items:center;gap:5px;font-variant-numeric:tabular-nums;font-weight:600;}
.anv-trend.up{color:#1B7A3D;}
.anv-trend.down{color:#B11F1F;}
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

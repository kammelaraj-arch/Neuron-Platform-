import type { CSSProperties } from 'react';

// Icon name → SVG path data. Includes the sensitivity-tier icon names from
// design-tokens (shield-check / shield-alert / shield-lock) plus common UI glyphs.
export const iconPaths = {
  'shield-check': 'M12 2l8 3v6c0 5-3.5 8.5-8 11-4.5-2.5-8-6-8-11V5l8-3zm-1.2 13.4l5-5-1.4-1.4-3.6 3.6-1.6-1.6L7.8 12l2.8 3.4z',
  'shield-alert': 'M12 2l8 3v6c0 5-3.5 8.5-8 11-4.5-2.5-8-6-8-11V5l8-3zm-1 5v5h2V7h-2zm0 7v2h2v-2h-2z',
  'shield-lock': 'M12 2l8 3v6c0 5-3.5 8.5-8 11-4.5-2.5-8-6-8-11V5l8-3zm-3 9v4a1 1 0 001 1h4a1 1 0 001-1v-4a1 1 0 00-1-1v-1a2 2 0 00-4 0v1a1 1 0 00-1 1zm2-1v-1a1 1 0 012 0v1h-2z',
  info: 'M12 2a10 10 0 100 20 10 10 0 000-20zm0 5a1.25 1.25 0 110 2.5A1.25 1.25 0 0112 7zm-1 4h2v6h-2v-6z',
  eye: 'M12 5c-5 0-9 4.5-10 7 1 2.5 5 7 10 7s9-4.5 10-7c-1-2.5-5-7-10-7zm0 11a4 4 0 110-8 4 4 0 010 8zm0-2a2 2 0 100-4 2 2 0 000 4z',
  lock: 'M6 10V8a6 6 0 1112 0v2h1a1 1 0 011 1v9a1 1 0 01-1 1H5a1 1 0 01-1-1v-9a1 1 0 011-1h1zm2 0h8V8a4 4 0 10-8 0v2z',
  check: 'M9 16.2l-3.5-3.5L4 14.2l5 5 11-11-1.5-1.5z',
  close: 'M18.3 5.7L12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7l1.4-1.4L10.6 10.6 16.9 4.3z',
  search: 'M10 2a8 8 0 105.3 14l5.4 5.4 1.4-1.4-5.4-5.4A8 8 0 0010 2zm0 2a6 6 0 110 12 6 6 0 010-12z',
  // Richer semantic glyphs (Material-style): sensitive→security, restricted→block,
  // audited→fact_check, required→priority_high (information uses `info`).
  security: 'M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z',
  block: 'M12 2a10 10 0 100 20 10 10 0 000-20zm0 2c1.85 0 3.54.63 4.9 1.69L5.69 16.9A7.92 7.92 0 014 12c0-4.42 3.58-8 8-8zm0 16c-1.85 0-3.54-.63-4.9-1.69L18.31 7.1A7.92 7.92 0 0120 12c0 4.42-3.58 8-8 8z',
  fact_check: 'M19 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V5a2 2 0 00-2-2zM10.5 16.5L7 13l1.41-1.41 2.09 2.08 4.59-4.58L16.5 10.5l-6 6zM18 9h-4V7h4v2z',
  priority_high: 'M10 3h4v10h-4V3zm0 14h4v4h-4v-4z',
  calendar: 'M7 2v2H5a2 2 0 00-2 2v13a2 2 0 002 2h14a2 2 0 002-2V6a2 2 0 00-2-2h-2V2h-2v2H9V2H7zm12 7v10H5V9h14z',
  expand_more: 'M7.4 8.6L12 13.2l4.6-4.6L18 10l-6 6-6-6z',
  upload: 'M11 16V7.8L8.4 10.4 7 9l5-5 5 5-1.4 1.4L13 7.8V16h-2zM5 20v-2h14v2H5z',
  image: 'M21 5v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2zM8 11l-3 4h14l-4.5-6-3.5 4.5L8 11z',
  place: 'M12 2a7 7 0 00-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 00-7-7zm0 9.5A2.5 2.5 0 1112 6.5a2.5 2.5 0 010 5z',
  grid_view: 'M3 3h8v8H3V3zm10 0h8v8h-8V3zM3 13h8v8H3v-8zm10 0h8v8h-8v-8z',
  view_list: 'M3 5h4v4H3V5zm6 0h12v4H9V5zM3 11h4v4H3v-4zm6 0h12v4H9v-4zM3 17h4v4H3v-4zm6 0h12v4H9v-4z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  delete: 'M6 7h12l-1 14H7L6 7zm3-3h6l1 2H8l1-2z',
  add: 'M11 11V5h2v6h6v2h-6v6h-2v-6H5v-2h6z',
  star: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
  star_border: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2zm0 4.8L10.1 10.6l-4.2.6 3 2.9-.72 4.17L12 15.4l3.82 2.87-.72-4.17 3-2.9-4.2-.6L12 6.8z',
  refresh: 'M17.65 6.35A8 8 0 104 12h2a6 6 0 1110.24-4.24L13 11h7V4l-2.35 2.35z',
  folder: 'M10 4H4a2 2 0 00-2 2v12a2 2 0 002 2h16a2 2 0 002-2V8a2 2 0 00-2-2h-8l-2-2z',
  camera: 'M9 2L7.17 4H4a2 2 0 00-2 2v12a2 2 0 002 2h16a2 2 0 002-2V6a2 2 0 00-2-2h-3.17L15 2H9zm3 15a5 5 0 110-10 5 5 0 010 10zm0-2a3 3 0 100-6 3 3 0 000 6z',
  phone: 'M6.6 10.8a15.5 15.5 0 006.6 6.6l2.2-2.2a1 1 0 011-.24 11.4 11.4 0 003.6.57 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1 11.4 11.4 0 00.57 3.6 1 1 0 01-.24 1l-2.23 2.2z',
  mail: 'M4 4h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zm0 4v10h16V8l-8 5-8-5zm0-2l8 5 8-5H4z',
  cart: 'M7 18a2 2 0 100 4 2 2 0 000-4zm10 0a2 2 0 100 4 2 2 0 000-4zM3 3h2l2.4 12.4a1 1 0 001 .8h9.2a1 1 0 001-.8L21 7H6',
  share: 'M14 9V5l7 7-7 7v-4.1c-5 0-8.5 1.6-11 5.1 1-5 4-10 11-11z',
  inbox: 'M4 4h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zm0 10h4a4 4 0 008 0h4M4 6v8',
  paperclip: 'M21 11.5l-8.5 8.5a5 5 0 01-7-7l8.5-8.5a3.5 3.5 0 015 5l-8.5 8.5a2 2 0 01-3-3l7.8-7.8',
} as const;

export type IconName = keyof typeof iconPaths;

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  /** Decorative by default; provide a title for meaningful icons. */
  title?: string;
  style?: CSSProperties;
}

export function Icon({ name, size = 16, color = 'currentColor', title, style }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={color}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      aria-label={title}
      style={{ flexShrink: 0, ...style }}
    >
      {title ? <title>{title}</title> : null}
      <path d={iconPaths[name]} />
    </svg>
  );
}

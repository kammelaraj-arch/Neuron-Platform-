export const SecurityLevel = {
  public: 'public',
  personal: 'personal',
  confidential: 'confidential',
  secret: 'secret',
  sensitive: 'sensitive',
} as const;
export type SecurityLevel = (typeof SecurityLevel)[keyof typeof SecurityLevel];

export const Scope = {
  personal: 'personal',
  family: 'family',
  circle: 'circle',
} as const;
export type Scope = (typeof Scope)[keyof typeof Scope];

export const Category = {
  primary: 'primary',
  secondary: 'secondary',
  additional: 'additional',
} as const;
export type Category = (typeof Category)[keyof typeof Category];

export const Retention = {
  very_short: 'very_short', // days
  short: 'short', // weeks
  medium: 'medium', // months
  long: 'long', // years
  lifetime: 'lifetime', // person's lifetime
  very_long: 'very_long', // e.g. 100 years
} as const;
export type Retention = (typeof Retention)[keyof typeof Retention];

export const Temporal = {
  current: 'current',
  historic: 'historic',
} as const;
export type Temporal = (typeof Temporal)[keyof typeof Temporal];

export interface Classification {
  securityLevel: SecurityLevel;
  scope: Scope;
  category: Category;
  retention: Retention;
  temporal: Temporal;
}

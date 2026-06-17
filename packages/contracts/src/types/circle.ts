export const CircleType = {
  family: 'family',
  // future: friends, extended_family, care_circle, household, community, professional
} as const;
export type CircleType = (typeof CircleType)[keyof typeof CircleType];

export const CircleRole = {
  owner: 'owner',
  admin: 'admin',
  member: 'member',
  viewer: 'viewer',
  guardian: 'guardian',
} as const;
export type CircleRole = (typeof CircleRole)[keyof typeof CircleRole];

export interface Circle {
  circleId: string;
  circleType: CircleType;
  region: string; // 'IN' | 'US' | 'UK' — data pinned to home region
}

export interface Membership {
  personId: string;
  circleId: string;
  role: CircleRole;
  scope: string[]; // which data domains this membership grants access to
  since: number; // unix ms
}

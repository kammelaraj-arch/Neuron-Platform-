export const RecipientType = {
  person: 'person',
  circle: 'circle',
  external: 'external',
} as const;
export type RecipientType = (typeof RecipientType)[keyof typeof RecipientType];

export type ShareRecipient =
  | { type: 'person'; personId: string }
  | { type: 'circle'; circleId: string }
  | { type: 'external'; email: string; name: string };

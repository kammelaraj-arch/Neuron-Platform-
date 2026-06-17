export const AuditEventType = {
  view: 'view',
  reveal: 'reveal',
  revealDenied: 'revealDenied',
  edit: 'edit',
  share: 'share',
  export: 'export',
  delete: 'delete',
  revoke: 'revoke',
  breakGlass: 'breakGlass',
} as const;
export type AuditEventType = (typeof AuditEventType)[keyof typeof AuditEventType];

export interface AuditEvent {
  type: AuditEventType;
  fieldName: string;
  circleId: string;
  at: number; // unix ms, client-stamped; server enriches with authoritative time
  purpose?: string;
  outcome?: 'success' | 'denied' | 'error';
  // NO plaintext values, NO PII — by design
}

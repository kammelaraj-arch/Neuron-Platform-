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

// --- Persisted, tamper-evident audit record (legacy `audit_log`). ---
// Distinct from the client-emitted AuditEvent above: this is the SERVER's
// append-only, hash-chained log entry. The legacy schema stored raw
// old_values/new_values JSON; we deliberately store only HASHES of the
// before/after snapshots so the log never holds plaintext or PII.
export const AuditOperation = {
  insert: 'INSERT',
  update: 'UPDATE',
  delete: 'DELETE',
  read: 'READ',
  login: 'LOGIN',
  execute: 'EXECUTE',
} as const;
export type AuditOperation = (typeof AuditOperation)[keyof typeof AuditOperation];

export interface AuditLogEntry {
  id: string;
  entity: string; // legacy table_name — entity/resource affected
  operation: AuditOperation;
  rowId: string; // legacy row_id — affected record id
  beforeHash?: string; // hash of prior snapshot (absent on INSERT)
  afterHash?: string; // hash of new snapshot (absent on DELETE)
  prevEntryHash?: string; // chain link to the previous entry
  entryHash: string; // hash of this entry — makes the chain tamper-evident
  changedBy: string; // legacy changed_by — actor id
  changedAt: number; // epoch ms, server-authoritative
}

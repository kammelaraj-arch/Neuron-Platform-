// Canonical lifecycle status for every entity row — the complete value set (combines the
// lifecycle, temporal and operational states a record can be in). Stored in the mandatory
// `status` column on every entity table. New entities default to 'active'; document versions
// use 'current' / 'superseded' / 'historic'.
export const EntityStatus = {
  draft: 'draft',           // being created, not yet in force
  active: 'active',         // live / in force (default for structural entities)
  current: 'current',       // the in-force version of a versioned record
  pending: 'pending',       // awaiting verification / approval
  verified: 'verified',     // checked & confirmed
  suspended: 'suspended',   // temporarily disabled
  locked: 'locked',         // locked (security / legal hold)
  superseded: 'superseded', // replaced by a newer version
  historic: 'historic',     // retained for history (a past version)
  expired: 'expired',       // past its validity date
  revoked: 'revoked',       // validity / access withdrawn
  archived: 'archived',     // moved to archive per retention policy
  deprecated: 'deprecated', // no longer used (catalog/definitions)
  deleted: 'deleted',       // soft-deleted (tombstone; row kept for audit)
} as const;
export type EntityStatus = (typeof EntityStatus)[keyof typeof EntityStatus];

/** All allowed status values (for validation / DB CHECK / UI dropdowns). */
export const ENTITY_STATUSES: EntityStatus[] = Object.values(EntityStatus);

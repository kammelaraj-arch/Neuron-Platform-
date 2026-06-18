// Tamper-evident audit log — the hash-chain primitives the OneFabric API uses to
// append and verify entries. Each entry hashes its own fields PLUS the previous
// entry's hash, so any insertion/edit/deletion of history breaks the chain and is
// detectable by re-running verifyChain. Pure (node:crypto only) and fully testable.
//
// Never hashes plaintext/PII — only the snapshot HASHES the API already computed
// (beforeHash/afterHash on AuditLogEntry).

import { createHash } from 'node:crypto';
import type { AuditLogEntry } from '@anvaya/contracts';

/** Entry fields supplied by the caller — the chain links (prev/entry hash) are derived. */
export type AuditEntryInput = Omit<AuditLogEntry, 'entryHash' | 'prevEntryHash'>;

/** Deterministic hash over the entry's content + its prev link (excludes entryHash). */
export function computeEntryHash(entry: Omit<AuditLogEntry, 'entryHash'>): string {
  const canonical = [
    entry.id,
    entry.entity,
    entry.operation,
    entry.rowId,
    entry.beforeHash ?? '',
    entry.afterHash ?? '',
    entry.prevEntryHash ?? '',
    entry.changedBy,
    String(entry.changedAt),
  ].join('|');
  return createHash('sha256').update(canonical).digest('hex');
}

/** Link a new entry onto the chain after `prev` (undefined for the first entry). */
export function appendEntry(prev: AuditLogEntry | undefined, input: AuditEntryInput): AuditLogEntry {
  const linked: Omit<AuditLogEntry, 'entryHash'> = prev
    ? { ...input, prevEntryHash: prev.entryHash }
    : { ...input };
  return { ...linked, entryHash: computeEntryHash(linked) };
}

/** Build a full chain from ordered inputs. */
export function buildChain(inputs: AuditEntryInput[]): AuditLogEntry[] {
  const out: AuditLogEntry[] = [];
  let prev: AuditLogEntry | undefined;
  for (const input of inputs) {
    const entry = appendEntry(prev, input);
    out.push(entry);
    prev = entry;
  }
  return out;
}

export interface ChainVerification {
  ok: boolean;
  length: number;
  /** Index of the first broken entry, if any. */
  brokenAt?: number;
  reason?: string;
}

/** Verify integrity: every entry's hash recomputes AND links to its predecessor. */
export function verifyChain(entries: AuditLogEntry[]): ChainVerification {
  let prevHash: string | undefined;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i]!;
    if ((e.prevEntryHash ?? undefined) !== prevHash) {
      return { ok: false, length: entries.length, brokenAt: i, reason: 'previous-hash link mismatch' };
    }
    if (computeEntryHash(e) !== e.entryHash) {
      return { ok: false, length: entries.length, brokenAt: i, reason: 'entry hash mismatch (content altered)' };
    }
    prevHash = e.entryHash;
  }
  return { ok: true, length: entries.length };
}

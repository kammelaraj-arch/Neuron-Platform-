import { describe, it, expect } from 'vitest';
import type { AuditLogEntry } from '@anvaya/contracts';
import { buildChain, verifyChain, appendEntry, computeEntryHash, type AuditEntryInput } from './hash-chain';

const T = 1_700_000_000_000;
const input = (i: number): AuditEntryInput => ({
  id: `a${i}`, entity: 'person', operation: 'UPDATE', rowId: `rec_${i}`,
  afterHash: `h${i}`, changedBy: 'user_1', changedAt: T + i,
});

describe('audit hash-chain', () => {
  it('links each entry to its predecessor and verifies clean', () => {
    const chain = buildChain([input(0), input(1), input(2)]);
    expect(chain[0]!.prevEntryHash).toBeUndefined();
    expect(chain[1]!.prevEntryHash).toBe(chain[0]!.entryHash);
    expect(chain[2]!.prevEntryHash).toBe(chain[1]!.entryHash);
    expect(verifyChain(chain)).toEqual({ ok: true, length: 3 });
  });

  it('detects content tampering (a changed field)', () => {
    const chain = buildChain([input(0), input(1), input(2)]);
    const tampered: AuditLogEntry[] = chain.map((e, i) => (i === 1 ? { ...e, changedBy: 'attacker' } : e));
    const r = verifyChain(tampered);
    expect(r.ok).toBe(false);
    expect(r.brokenAt).toBe(1);
  });

  it('detects a deleted entry (broken link)', () => {
    const chain = buildChain([input(0), input(1), input(2)]);
    const r = verifyChain([chain[0]!, chain[2]!]); // entry 1 removed
    expect(r.ok).toBe(false);
    expect(r.brokenAt).toBe(1);
  });

  it('computeEntryHash is deterministic and excludes entryHash itself', () => {
    const e = appendEntry(undefined, input(0));
    expect(computeEntryHash(e)).toBe(e.entryHash);
  });
});

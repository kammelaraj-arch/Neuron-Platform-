'use client';

// Audit Log — tamper-evident, hash-chained activity log. The entries are built through
// the REAL domain hash-chain (buildChain) and verified live with verifyChain, so the
// "chain verified" badge is genuine, not cosmetic. Demonstration entries only; in
// production these stream from the server's append-only log (audit:read scope).

import { useMemo } from 'react';
import { ThemeProvider, DataGrid } from '@anvaya/ui-web';
import type { GridDataSource } from '@anvaya/ui-core';
import type { AuditLogEntry, AuditOperation } from '@anvaya/contracts';
import { buildChain, verifyChain, type AuditEntryInput } from '@anvaya/domain';
import { Pill, shortHash, whenStr, type Tone } from '../../../components/cells';

const T = Date.UTC(2026, 5, 18, 9, 0, 0);
const DEMO_INPUTS: AuditEntryInput[] = [
  { id: 'a1', entity: 'person', operation: 'INSERT', rowId: 'rec_asha', afterHash: 'h_a1', changedBy: 'asha', changedAt: T },
  { id: 'a2', entity: 'person', operation: 'LOGIN', rowId: 'asha', changedBy: 'asha', changedAt: T + 60_000 },
  { id: 'a3', entity: 'document', operation: 'INSERT', rowId: 'doc_passport', afterHash: 'h_a3', changedBy: 'asha', changedAt: T + 120_000 },
  { id: 'a4', entity: 'person', operation: 'UPDATE', rowId: 'rec_asha', beforeHash: 'h_a1', afterHash: 'h_a4', changedBy: 'ravi', changedAt: T + 200_000 },
  { id: 'a5', entity: 'person.mobile', operation: 'READ', rowId: 'rec_asha', changedBy: 'ravi', changedAt: T + 240_000 },
  { id: 'a6', entity: 'apikey', operation: 'EXECUTE', rowId: 'key_ingest', changedBy: 'system', changedAt: T + 300_000 },
  { id: 'a7', entity: 'document', operation: 'DELETE', rowId: 'doc_draft', beforeHash: 'h_a7', changedBy: 'admin', changedAt: T + 360_000 },
  { id: 'a8', entity: 'person.pan', operation: 'READ', rowId: 'rec_asha', changedBy: 'admin', changedAt: T + 420_000 },
  { id: 'a9', entity: 'circle', operation: 'UPDATE', rowId: 'c_mehta', beforeHash: 'h_c0', afterHash: 'h_c1', changedBy: 'asha', changedAt: T + 480_000 },
  { id: 'a10', entity: 'role', operation: 'UPDATE', rowId: 'r_admin', beforeHash: 'h_r0', afterHash: 'h_r1', changedBy: 'admin', changedAt: T + 540_000 },
];

const OP_TONE: Record<AuditOperation, Tone> = {
  INSERT: 'green', UPDATE: 'amber', DELETE: 'red', READ: 'grey', LOGIN: 'blue', EXECUTE: 'blue',
};

const source: GridDataSource<AuditLogEntry> = {
  columns: [
    { key: 'changedAt', header: 'When', value: (r) => r.changedAt },
    { key: 'changedBy', header: 'Actor' },
    { key: 'operation', header: 'Operation' },
    { key: 'entity', header: 'Resource' },
    { key: 'rowId', header: 'Record' },
    { key: 'entryHash', header: 'Entry hash' },
  ],
  rows: [],
};

export default function AuditPage() {
  const entries = useMemo(() => buildChain(DEMO_INPUTS).reverse(), []); // newest first
  const ordered = useMemo(() => [...entries].reverse(), [entries]); // chain order for verify
  const verification = useMemo(() => verifyChain(ordered), [ordered]);
  const src: GridDataSource<AuditLogEntry> = { columns: source.columns, rows: entries };

  return (
    <main>
      <h1 className="admin-h1">Audit log</h1>
      <p className="admin-lead">
        Append-only, <strong>hash-chained</strong> activity log — every entry hashes the previous one,
        so any edit or deletion of history is detectable. No plaintext or PII is ever stored (only
        snapshot hashes). Demonstration entries, verified live with the real domain chain.
      </p>

      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 14, padding: '8px 14px', borderRadius: 10,
        background: verification.ok ? 'rgba(27,122,61,0.14)' : 'rgba(177,31,31,0.14)', color: verification.ok ? '#1B7A3D' : '#B11F1F', fontWeight: 700, fontSize: 13 }}>
        {verification.ok ? `✓ Chain verified · ${verification.length} entries` : `✗ Chain broken at entry ${verification.brokenAt} (${verification.reason})`}
      </div>

      <ThemeProvider>
        <DataGrid
          source={src}
          title="Activity"
          theme="graphite"
          pageSize={8}
          rowKey={(r) => r.id}
          searchPlaceholder="Search actor, resource, record…"
          cellRenderers={{
            changedAt: (r) => whenStr(r.changedAt),
            operation: (r) => <Pill label={r.operation} tone={OP_TONE[r.operation]} />,
            entity: (r) => <code style={{ fontSize: 12.5 }}>{r.entity}</code>,
            rowId: (r) => <code style={{ fontSize: 12.5 }}>{r.rowId}</code>,
            entryHash: (r) => <code style={{ fontSize: 12 }} title={r.entryHash}>{shortHash(r.entryHash)}</code>,
          }}
        />
      </ThemeProvider>
    </main>
  );
}

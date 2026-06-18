'use client';

// Typeahead / FK-lookup — the universal reference picker. Start typing to search
// another table; matches populate below in a multi-column TABLE or stacked LIST style
// (driven by metadata), plus a "Create new" row that opens the quick-create flow. On
// select the control stores the chosen FOREIGN KEY id as its value (contract.value) and
// the row text as the display — the same key-vs-display split as the address control,
// so field-level keys/updates target a stable handle. Sleek styling via `anv-*` classes.

import { useMemo, useState } from 'react';
import type { ControlContract } from '@anvaya/contracts';
import { colors } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';

export interface ControlBodyProps {
  contract: ControlContract;
}

interface LookupRow { id: string; cells: string[] }

export function TypeaheadControl({ contract }: ControlBodyProps) {
  const disabled = contract.readOnly;
  const lookup = contract.lookup;
  const style = lookup?.displayStyle ?? 'table';
  const allowCreate = lookup?.allowCreate ?? true;
  const baseRows: LookupRow[] = lookup?.rows ?? [];

  const seedId = contract.value == null ? '' : String(contract.value);
  const [selId, setSelId] = useState(seedId);
  const [selText, setSelText] = useState(seedId ? contract.displayValue : '');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newCells, setNewCells] = useState<string[]>([]);
  const [extraRows, setExtraRows] = useState<LookupRow[]>([]);

  const rows = useMemo(() => [...extraRows, ...baseRows], [extraRows, baseRows]);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = q ? rows.filter((r) => r.cells.join(' ').toLowerCase().includes(q)) : rows;
    return pool.slice(0, 8);
  }, [rows, query]);

  const rowText = (r: LookupRow) => r.cells.filter(Boolean).join(' — ');
  const pick = (r: LookupRow) => { setSelId(r.id); setSelText(rowText(r)); setOpen(false); setQuery(''); setCreating(false); setNewCells([]); };
  const clear = () => { setSelId(''); setSelText(''); setOpen(false); setQuery(''); };

  const cols = lookup?.columns ?? [];
  // The reference entity this control points at (FK target), prettified for labels.
  const entityLabel = (contract.reference?.entityId ?? 'record').replace(/^e_/, '').replace(/_/g, ' ');
  // Quick-create fields = the lookup columns (the entity's key fields); fall back to a name.
  const createCols = cols.length ? cols : ['Name'];
  const setCell = (i: number) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setNewCells((c) => { const n = [...c]; n[i] = e.target.value; return n; });
  // Open the quick-create form for the reference entity, seeded with what was typed.
  const openCreate = () => {
    setNewCells(query.trim() ? [query.trim()] : []);
    setCreating(true);
  };
  const saveNew = () => {
    const filled = createCols.map((_, i) => (newCells[i] ?? '').trim());
    if (!filled.some(Boolean)) return;
    const key = filled.filter(Boolean).join(' ');
    const id = `new_${key.replace(/\s+/g, '').toLowerCase()}_${Math.random().toString(36).slice(2, 6)}`;
    const r: LookupRow = { id, cells: filled };
    setExtraRows((x) => [r, ...x]);
    pick(r);
  };

  // Hidden input carries the FK id (the stored value) for form submission / field updates.
  const keyInput = <input type="hidden" name={contract.binding.fieldId} value={selId} readOnly />;

  // --- SELECTED: compact card; value = FK id (chip), text = display. ---
  if (selId) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {keyInput}
        <div className="anv-card" style={{ padding: 12, display: 'flex', gap: 10, alignItems: 'center' }}>
          <Icon name="check" size={18} color={colors.green600} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, color: colors.neutral900 }}>{selText}</div>
            <span title="Stored value (foreign key)" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontFamily: 'var(--anvaya-mono, monospace)', color: colors.neutral500, background: '#F1F2F5', borderRadius: 6, padding: '2px 7px', marginTop: 6 }}>
              <Icon name="lock" size={11} color={colors.neutral500} /> {selId}
            </span>
          </div>
          {!disabled ? (
            <button type="button" className="anv-btn" onClick={clear}>
              <Icon name="edit" size={14} color={colors.neutral700} /> Change
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  // --- SEARCH: type-ahead; matches in table/list style; Create-new row. ---
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {keyInput}
      <span className="anv-grid-search">
        <Icon name="search" size={16} color={colors.neutral500} />
        <input
          aria-label={contract.label}
          placeholder="Start typing to search…"
          value={query}
          disabled={disabled}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
        />
      </span>

      {open ? (
        <div className="anv-card" style={{ overflow: 'hidden', boxShadow: 'none' }}>
          {!creating ? (
          <div style={{ maxHeight: 224, overflowY: 'auto' }}>
            {cols.length && style === 'table' && matches.length ? (
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols.length},1fr)`, gap: 8, padding: '7px 12px', background: '#F7F8FA', fontSize: 11, fontWeight: 700, color: colors.neutral500, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                {cols.map((c, i) => <span key={i}>{c}</span>)}
              </div>
            ) : null}
            {matches.length === 0 ? (
              <div style={{ padding: 12, fontSize: 13, color: colors.neutral500 }}>No matches — try a different search.</div>
            ) : (
              matches.map((r) =>
                style === 'table' ? (
                  <button key={r.id} type="button" onClick={() => pick(r)}
                    style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, r.cells.length)},1fr)`, gap: 8, width: '100%', textAlign: 'left', padding: '10px 12px', borderBottom: `1px solid ${colors.neutral100}`, background: '#fff', cursor: 'pointer', fontSize: 14 }}>
                    {r.cells.map((c, i) => (
                      <span key={i} style={{ color: i === 0 ? colors.neutral900 : colors.neutral600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c}</span>
                    ))}
                  </button>
                ) : (
                  <button key={r.id} type="button" onClick={() => pick(r)}
                    style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px', borderBottom: `1px solid ${colors.neutral100}`, background: '#fff', cursor: 'pointer' }}>
                    {r.cells.map((c, i) => (
                      <div key={i} style={{ color: i === 0 ? colors.neutral900 : colors.neutral600, fontSize: i === 0 ? 14 : 12.5 }}>{c}</div>
                    ))}
                  </button>
                ),
              )
            )}
          </div>
          ) : null}
          {allowCreate ? (
            creating ? (
              // Quick-create form for the reference entity — one field per lookup column.
              <div style={{ padding: 12, background: '#EAF2FF', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: colors.blue700, textTransform: 'capitalize' }}>
                  <Icon name="add" size={15} color={colors.blue700} /> Create new {entityLabel}
                </div>
                {createCols.map((c, i) => (
                  <input key={i} className="anv-input" aria-label={c} placeholder={c} value={newCells[i] ?? ''} disabled={disabled}
                    onChange={setCell(i)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveNew(); } }} />
                ))}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="anv-btn anv-btn-primary" onClick={saveNew}>Save &amp; select</button>
                  <button type="button" className="anv-btn" onClick={() => { setCreating(false); setNewCells([]); }}>Cancel</button>
                </div>
                <span style={{ fontSize: 11, color: colors.neutral500 }}>
                  Quick-create for the {entityLabel} entity. In production this opens the entity&apos;s full create form.
                </span>
              </div>
            ) : (
              <button type="button" onClick={openCreate}
                style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', textAlign: 'left', padding: '11px 12px', background: '#EAF2FF', color: colors.blue700, cursor: 'pointer', fontSize: 13.5, fontWeight: 600, border: 'none' }}>
                <Icon name="add" size={16} color={colors.blue700} /> Create new {entityLabel}
              </button>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

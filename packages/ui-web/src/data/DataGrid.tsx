'use client';

// DataGrid — the universal multi-record control. Search + sortable columns + paging by
// default; optional row selection (single/multi), per-row + bulk action buttons, and a
// table⇄list view that adapts to the device (auto-list on narrow screens). "Just change
// the data source." Logic is headless in @anvaya/ui-core; this is the render skin.

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { ColumnDef, GridDataSource, SelectionMode } from '@anvaya/ui-core';
import { useDataGrid, useGridSelection } from '@anvaya/ui-core';
import { colors, spacing } from '@anvaya/design-tokens';
import { Icon, type IconName } from '../primitives/Icon';

export interface RowAction<T> {
  label: string;
  icon?: IconName;
  onClick: (row: T) => void;
}

export interface DataGridProps<T> {
  source: GridDataSource<T>;
  pageSize?: number;
  searchable?: boolean;
  searchPlaceholder?: string;
  rowKey?: (row: T, index: number) => string;
  renderCell?: (row: T, column: ColumnDef<T>) => ReactNode;
  emptyLabel?: string;
  /** Row selection: 'none' (default), 'single' (radio) or 'multi' (checkbox). */
  selection?: SelectionMode;
  onSelectionChange?: (selectedKeys: string[]) => void;
  /** Per-row action buttons ("action bits"). */
  rowActions?: RowAction<T>[];
  /** Show the table⇄list view toggle. */
  allowViewToggle?: boolean;
  initialView?: 'table' | 'list';
}

function useIsNarrow(maxWidth = 640): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(`(max-width: ${maxWidth}px)`);
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [maxWidth]);
  return narrow;
}

function cellValue<T>(col: ColumnDef<T>, row: T): unknown {
  return col.value ? col.value(row) : (row as Record<string, unknown>)[col.key];
}
function defaultCell<T>(row: T, col: ColumnDef<T>): ReactNode {
  const v = cellValue(col, row);
  return v === null || v === undefined ? '—' : String(v);
}

const btn = (active = false): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  fontSize: 13,
  padding: '6px 10px',
  borderRadius: 7,
  border: `1px solid ${colors.neutral200}`,
  background: active ? colors.blue50 : '#fff',
  color: active ? colors.blue700 : colors.neutral700,
  cursor: 'pointer',
});

export function DataGrid<T>({
  source,
  pageSize = 10,
  searchable = true,
  searchPlaceholder = 'Search…',
  rowKey,
  renderCell,
  emptyLabel = 'No matching rows',
  selection = 'none',
  onSelectionChange,
  rowActions,
  allowViewToggle = true,
  initialView,
}: DataGridProps<T>) {
  const grid = useDataGrid<T>({ source, pageSize });
  const sel = useGridSelection(selection);
  const narrow = useIsNarrow();
  const [view, setView] = useState<'table' | 'list'>(initialView ?? 'table');
  // Device-adaptive: on a narrow screen default to list unless the user overrode it.
  const [userPicked, setUserPicked] = useState(false);
  const effectiveView = userPicked ? view : narrow ? 'list' : view;

  const cell = renderCell ?? defaultCell;
  const keyOf = (row: T, i: number) => (rowKey ? rowKey(row, i) : String(i));
  const pageKeys = grid.rows.map((r, i) => keyOf(r, i));

  const selectedKey = sel.selected.join(',');
  useEffect(() => {
    onSelectionChange?.(sel.selected);
  }, [selectedKey, onSelectionChange, sel.selected]);

  function SelControl({ k }: { k: string }) {
    if (selection === 'none') return null;
    const type = selection === 'single' ? 'radio' : 'checkbox';
    return (
      <input
        type={type}
        aria-label="Select row"
        checked={sel.isSelected(k)}
        onChange={() => sel.toggle(k)}
      />
    );
  }

  function Actions({ row }: { row: T }) {
    if (!rowActions?.length) return null;
    return (
      <span style={{ display: 'inline-flex', gap: 6 }}>
        {rowActions.map((a) => (
          <button key={a.label} type="button" title={a.label} aria-label={a.label} onClick={() => a.onClick(row)} style={btn()}>
            {a.icon ? <Icon name={a.icon} size={14} color={colors.neutral600} /> : a.label}
          </button>
        ))}
      </span>
    );
  }

  const toolbar = (
    <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2], padding: spacing[2], borderBottom: `1px solid ${colors.neutral200}`, flexWrap: 'wrap' }}>
      {searchable ? (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 160 }}>
          <Icon name="search" size={16} color={colors.neutral500} />
          <input
            type="search"
            aria-label="Search table"
            placeholder={searchPlaceholder}
            value={grid.search}
            onChange={(e) => grid.setSearch(e.target.value)}
            style={{ border: 'none', outline: 'none', fontSize: 14, flex: 1, background: 'transparent', color: colors.neutral900 }}
          />
        </span>
      ) : <span style={{ flex: 1 }} />}
      <span style={{ fontSize: 12, color: colors.neutral500 }}>
        {grid.total} rows{selection !== 'none' && sel.selected.length ? ` · ${sel.selected.length} selected` : ''}
      </span>
      {allowViewToggle ? (
        <span style={{ display: 'inline-flex', gap: 4 }}>
          <button type="button" title="Table view" aria-label="Table view" style={btn(effectiveView === 'table')} onClick={() => { setUserPicked(true); setView('table'); }}>
            <Icon name="grid_view" size={15} color={effectiveView === 'table' ? colors.blue700 : colors.neutral600} />
          </button>
          <button type="button" title="List view" aria-label="List view" style={btn(effectiveView === 'list')} onClick={() => { setUserPicked(true); setView('list'); }}>
            <Icon name="view_list" size={15} color={effectiveView === 'list' ? colors.blue700 : colors.neutral600} />
          </button>
        </span>
      ) : null}
    </div>
  );

  const pager = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: spacing[2], borderTop: `1px solid ${colors.neutral200}` }}>
      <span style={{ fontSize: 12, color: colors.neutral500 }}>Page {grid.page} of {grid.totalPages}</span>
      <span style={{ display: 'flex', gap: spacing[1] }}>
        <button type="button" onClick={grid.prevPage} disabled={grid.page <= 1} style={{ ...btn(), opacity: grid.page <= 1 ? 0.5 : 1 }}>Previous</button>
        <button type="button" onClick={grid.nextPage} disabled={grid.page >= grid.totalPages} style={{ ...btn(), opacity: grid.page >= grid.totalPages ? 0.5 : 1 }}>Next</button>
      </span>
    </div>
  );

  return (
    <div style={{ border: `1px solid ${colors.neutral200}`, borderRadius: 10, overflow: 'hidden', background: '#fff' }}>
      {toolbar}

      {grid.rows.length === 0 ? (
        <div style={{ padding: spacing[4], textAlign: 'center', color: colors.neutral500 }}>{emptyLabel}</div>
      ) : effectiveView === 'table' ? (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
            <thead>
              <tr>
                {selection !== 'none' ? (
                  <th style={{ padding: `${spacing[2]}px ${spacing[3]}px`, borderBottom: `1px solid ${colors.neutral200}`, background: colors.neutral50, width: 36 }}>
                    {selection === 'multi' ? (
                      <input type="checkbox" aria-label="Select all" checked={sel.allSelected(pageKeys)} onChange={() => sel.toggleAll(pageKeys)} />
                    ) : null}
                  </th>
                ) : null}
                {source.columns.map((col) => {
                  const sortable = col.sortable !== false;
                  const isSorted = grid.sortKey === col.key;
                  return (
                    <th key={col.key} aria-sort={isSorted ? (grid.sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                      style={{ textAlign: col.align ?? 'left', padding: `${spacing[2]}px ${spacing[3]}px`, borderBottom: `1px solid ${colors.neutral200}`, color: colors.neutral600, fontWeight: 600, whiteSpace: 'nowrap', background: colors.neutral50 }}>
                      {sortable ? (
                        <button type="button" onClick={() => grid.toggleSort(col.key)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'inherit', font: 'inherit', fontWeight: 600 }}>
                          {col.header}
                          <span aria-hidden="true" style={{ color: isSorted ? colors.blue600 : colors.neutral300 }}>{isSorted ? (grid.sortDir === 'asc' ? '▲' : '▼') : '↕'}</span>
                        </button>
                      ) : col.header}
                    </th>
                  );
                })}
                {rowActions?.length ? <th style={{ padding: `${spacing[2]}px ${spacing[3]}px`, borderBottom: `1px solid ${colors.neutral200}`, background: colors.neutral50 }} /> : null}
              </tr>
            </thead>
            <tbody>
              {grid.rows.map((row, i) => {
                const k = keyOf(row, i);
                return (
                  <tr key={k} style={{ background: sel.isSelected(k) ? colors.blue50 : 'transparent' }}>
                    {selection !== 'none' ? <td style={{ padding: `${spacing[2]}px ${spacing[3]}px`, borderBottom: `1px solid ${colors.neutral100}` }}><SelControl k={k} /></td> : null}
                    {source.columns.map((col) => (
                      <td key={col.key} style={{ textAlign: col.align ?? 'left', padding: `${spacing[2]}px ${spacing[3]}px`, borderBottom: `1px solid ${colors.neutral100}`, color: colors.neutral900, whiteSpace: 'nowrap' }}>
                        {cell(row, col)}
                      </td>
                    ))}
                    {rowActions?.length ? <td style={{ padding: `${spacing[2]}px ${spacing[3]}px`, borderBottom: `1px solid ${colors.neutral100}`, textAlign: 'right' }}><Actions row={row} /></td> : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        // List / card view — device-adaptive (auto on narrow screens).
        <div style={{ display: 'grid', gap: spacing[2], padding: spacing[2] }}>
          {grid.rows.map((row, i) => {
            const k = keyOf(row, i);
            return (
              <div key={k} style={{ border: `1px solid ${sel.isSelected(k) ? colors.blue600 : colors.neutral200}`, borderRadius: 8, padding: spacing[3], display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <SelControl k={k} />
                    <strong style={{ fontSize: 14, color: colors.neutral900 }}>{String(cellValue(source.columns[0]!, row) ?? '')}</strong>
                  </span>
                  <Actions row={row} />
                </div>
                {source.columns.slice(1).map((col) => (
                  <div key={col.key} style={{ display: 'flex', gap: 8, fontSize: 13 }}>
                    <span style={{ color: colors.neutral500, minWidth: 110 }}>{col.header}</span>
                    <span style={{ color: colors.neutral900 }}>{cell(row, col)}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {pager}
    </div>
  );
}

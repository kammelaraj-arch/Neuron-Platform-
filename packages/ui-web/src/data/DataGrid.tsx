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

// Compact numbered page list with ellipses, e.g. 1 … 4 5 6 … 20. Always keeps the
// first/last page and a window around the current page — touch-friendly + mobile-safe.
function pageList(current: number, total: number): (number | 'dots')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const keep = new Set([1, total, current, current - 1, current + 1]);
  const pages = [...keep].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: (number | 'dots')[] = [];
  let prev = 0;
  for (const p of pages) {
    if (p - prev > 1) out.push('dots');
    out.push(p);
    prev = p;
  }
  return out;
}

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
    <div className="anv-grid-bar">
      {searchable ? (
        <span className="anv-grid-search">
          <Icon name="search" size={16} color={colors.neutral500} />
          <input
            type="search"
            aria-label="Search table"
            placeholder={searchPlaceholder}
            value={grid.search}
            onChange={(e) => grid.setSearch(e.target.value)}
          />
        </span>
      ) : <span style={{ flex: 1 }} />}
      <span style={{ fontSize: 12.5, color: colors.neutral500, fontWeight: 500 }}>
        {grid.total} rows{selection !== 'none' && sel.selected.length ? ` · ${sel.selected.length} selected` : ''}
      </span>
      {allowViewToggle ? (
        <span className="anv-seg">
          <button type="button" title="Table view" aria-label="Table view" aria-pressed={effectiveView === 'table'} onClick={() => { setUserPicked(true); setView('table'); }}>
            <Icon name="grid_view" size={15} color={effectiveView === 'table' ? colors.blue700 : colors.neutral600} />
          </button>
          <button type="button" title="List view" aria-label="List view" aria-pressed={effectiveView === 'list'} onClick={() => { setUserPicked(true); setView('list'); }}>
            <Icon name="view_list" size={15} color={effectiveView === 'list' ? colors.blue700 : colors.neutral600} />
          </button>
        </span>
      ) : null}
    </div>
  );

  // Numbered pagination at the bottom (page numbers, not Prev/Next text). Compact ‹ ›
  // arrows flank the numbers; the number list collapses with … on many pages.
  const pages = pageList(grid.page, grid.totalPages);
  const pager = grid.totalPages > 1 ? (
    <nav className="anv-pager" aria-label="Pagination">
      <button type="button" className="anv-page" aria-label="Previous page" onClick={grid.prevPage} disabled={grid.page <= 1}>‹</button>
      {pages.map((p, i) =>
        p === 'dots' ? (
          <span key={`d${i}`} className="anv-page-dots" aria-hidden="true">…</span>
        ) : (
          <button
            key={p}
            type="button"
            className={`anv-page${p === grid.page ? ' anv-page-active' : ''}`}
            aria-label={`Page ${p}`}
            aria-current={p === grid.page ? 'page' : undefined}
            onClick={() => grid.setPage(p)}
          >
            {p}
          </button>
        ),
      )}
      <button type="button" className="anv-page" aria-label="Next page" onClick={grid.nextPage} disabled={grid.page >= grid.totalPages}>›</button>
    </nav>
  ) : null;

  return (
    <div className="anv-grid-wrap">
      {toolbar}

      {grid.rows.length === 0 ? (
        <div style={{ padding: spacing[4], textAlign: 'center', color: colors.neutral500 }}>{emptyLabel}</div>
      ) : effectiveView === 'table' ? (
        <div style={{ overflowX: 'auto' }}>
          <table className="anv-grid">
            <thead>
              <tr>
                {selection !== 'none' ? (
                  <th style={{ padding: `${spacing[2]}px ${spacing[3]}px`, width: 36 }}>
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
                      style={{ textAlign: col.align ?? 'left', padding: `${spacing[2]}px ${spacing[3]}px` }}>
                      {sortable ? (
                        <button type="button" onClick={() => grid.toggleSort(col.key)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'inherit', font: 'inherit', fontWeight: 600, background: 'transparent', border: 'none', cursor: 'pointer' }}>
                          {col.header}
                          <span aria-hidden="true" style={{ color: isSorted ? colors.blue600 : colors.neutral300 }}>{isSorted ? (grid.sortDir === 'asc' ? '▲' : '▼') : '↕'}</span>
                        </button>
                      ) : col.header}
                    </th>
                  );
                })}
                {rowActions?.length ? <th style={{ padding: `${spacing[2]}px ${spacing[3]}px` }} /> : null}
              </tr>
            </thead>
            <tbody>
              {grid.rows.map((row, i) => {
                const k = keyOf(row, i);
                return (
                  <tr key={k} data-selected={sel.isSelected(k)}>
                    {selection !== 'none' ? <td style={{ padding: `${spacing[2]}px ${spacing[3]}px` }}><SelControl k={k} /></td> : null}
                    {source.columns.map((col) => (
                      <td key={col.key} style={{ textAlign: col.align ?? 'left', padding: `${spacing[2]}px ${spacing[3]}px`, whiteSpace: 'nowrap' }}>
                        {cell(row, col)}
                      </td>
                    ))}
                    {rowActions?.length ? <td style={{ padding: `${spacing[2]}px ${spacing[3]}px`, textAlign: 'right' }}><Actions row={row} /></td> : null}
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
              <div key={k} className="anv-grid-card" data-selected={sel.isSelected(k)} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <SelControl k={k} />
                    <strong style={{ fontSize: 14.5, color: colors.neutral900 }}>{String(cellValue(source.columns[0]!, row) ?? '')}</strong>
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

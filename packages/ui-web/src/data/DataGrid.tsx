'use client';

// DataGrid — the universal multi-record control. Search + sortable columns + paging by
// default; optional row selection (single/multi), per-row + bulk action buttons, and a
// table⇄list view that adapts to the device (auto-list on narrow screens). "Just change
// the data source." Logic is headless in @anvaya/ui-core; this is the render skin.

import { useEffect, useRef, useState } from 'react';
import type { ReactNode, CSSProperties, RefObject } from 'react';
import type { ColumnDef, GridDataSource, SelectionMode } from '@anvaya/ui-core';
import { useDataGrid, useGridSelection } from '@anvaya/ui-core';
import { colors, spacing } from '@anvaya/design-tokens';
import { Icon, type IconName } from '../primitives/Icon';

export interface RowAction<T> {
  label: string;
  icon?: IconName;
  onClick: (row: T) => void;
}

// Grid colour scheme. Each value maps to a CSS custom property consumed by the
// `.anv-grid*` styles, so a palette re-skins the whole grid. Light defaults live in the
// stylesheet; a palette overrides them. Pick a preset by name or pass a custom object.
export type GridPalette = Partial<
  Record<'--g-surface' | '--g-header' | '--g-border' | '--g-line' | '--g-text' | '--g-dim' | '--g-alt' | '--g-hover' | '--g-sel' | '--g-accent' | '--g-accent2', string>
>;
export type GridThemeName = 'light' | 'cloud' | 'mint' | 'violet' | 'graphite';

export const gridThemes: Record<GridThemeName, GridPalette> = {
  light: {}, // stylesheet defaults — clean white, blue accent
  cloud: { '--g-surface': '#FBFCFE', '--g-header': '#EEF3FB', '--g-border': '#E2E9F3', '--g-line': '#EDF1F7', '--g-alt': '#F5F8FD', '--g-hover': '#E9F1FF', '--g-sel': '#DCEAFF', '--g-accent': '#2F6BFF', '--g-accent2': '#4D82FF', '--g-dim': '#6B7790' },
  mint: { '--g-surface': '#FBFEFC', '--g-header': '#EEF7F2', '--g-border': '#DCEDE4', '--g-line': '#E9F3ED', '--g-alt': '#F4FBF7', '--g-hover': '#E4F6EC', '--g-sel': '#D5F1E1', '--g-accent': '#0FA771', '--g-accent2': '#16C085', '--g-dim': '#5B7568' },
  violet: { '--g-surface': '#FDFCFE', '--g-header': '#F3EFFB', '--g-border': '#E7DFF6', '--g-line': '#EFE9F9', '--g-alt': '#F8F5FD', '--g-hover': '#EEE7FF', '--g-sel': '#E3D9FF', '--g-accent': '#6E56CF', '--g-accent2': '#8268E6', '--g-dim': '#6B6480' },
  graphite: { '--g-surface': '#141B26', '--g-header': '#1C2533', '--g-border': '#2A3442', '--g-line': '#222C39', '--g-text': '#E5EAF1', '--g-dim': '#8A97A8', '--g-alt': '#171F2B', '--g-hover': '#1F2B3B', '--g-sel': '#243349', '--g-accent': '#2F81F7', '--g-accent2': '#4C9DFF' },
};

export interface DataGridProps<T> {
  source: GridDataSource<T>;
  pageSize?: number;
  searchable?: boolean;
  searchPlaceholder?: string;
  rowKey?: (row: T, index: number) => string;
  renderCell?: (row: T, column: ColumnDef<T>) => ReactNode;
  /** Per-column custom cell renderers, keyed by column key (status pills, heatmaps…). */
  cellRenderers?: Record<string, (row: T) => ReactNode>;
  emptyLabel?: string;
  /** Row selection: 'none' (default), 'single' (radio) or 'multi' (checkbox). */
  selection?: SelectionMode;
  onSelectionChange?: (selectedKeys: string[]) => void;
  /** Per-row action buttons ("action bits"). */
  rowActions?: RowAction<T>[];
  /** Show the table⇄list view toggle. */
  allowViewToggle?: boolean;
  initialView?: 'table' | 'list';
  /** Optional title shown at the left of the toolbar (e.g. "Family members"). */
  title?: ReactNode;
  /** Colour scheme — a preset name or a custom palette of CSS variables. */
  theme?: GridThemeName | GridPalette;
  /** Footer "page total" row: returns per-column-key content from the current page rows. */
  pageSummary?: (pageRows: T[]) => Record<string, ReactNode>;
  /** Rows-per-page choices shown in the footer selector. */
  pageSizeOptions?: number[];
}

// Measure the grid's OWN container width (not the viewport) so it switches to the
// card view whenever it's placed in a narrow column — the table never gets cramped.
function useContainerNarrow(threshold = 560): [RefObject<HTMLDivElement | null>, boolean] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      if (w > 0) setNarrow(w < threshold);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [threshold]);
  return [ref, narrow];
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
  cellRenderers,
  selection = 'none',
  onSelectionChange,
  rowActions,
  allowViewToggle = true,
  initialView,
  title,
  theme = 'light',
  pageSummary,
  pageSizeOptions = [10, 20, 50, 100],
}: DataGridProps<T>) {
  const grid = useDataGrid<T>({ source, pageSize });
  const sel = useGridSelection(selection);
  const [wrapRef, narrow] = useContainerNarrow(560);
  const [view, setView] = useState<'table' | 'list'>(initialView ?? 'table');
  // Device-adaptive: on a narrow screen default to list unless the user overrode it.
  const [userPicked, setUserPicked] = useState(false);
  const effectiveView = userPicked ? view : narrow ? 'list' : view;

  const palette = (typeof theme === 'string' ? gridThemes[theme] : theme) ?? {};
  const cell = (row: T, col: ColumnDef<T>): ReactNode => {
    const custom = cellRenderers?.[col.key];
    if (custom) return custom(row);
    if (renderCell) return renderCell(row, col);
    return defaultCell(row, col);
  };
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
      {title ? <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--g-text)', marginRight: 4 }}>{title}</span> : null}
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

  // Bottom bar: "Records X–Y of N" · numbered pages (« ‹ 1 … › ») · rows-per-page select.
  const pages = pageList(grid.page, grid.totalPages);
  const start = grid.total === 0 ? 0 : (grid.page - 1) * grid.pageSize + 1;
  const end = Math.min(grid.total, grid.page * grid.pageSize);
  const pager = (
    <div className="anv-pager">
      <span className="anv-grid-meta">Records {start}–{end} of {grid.total}</span>
      <nav style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }} aria-label="Pagination">
        <button type="button" className="anv-page" aria-label="First page" onClick={() => grid.setPage(1)} disabled={grid.page <= 1}>«</button>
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
        <button type="button" className="anv-page" aria-label="Last page" onClick={() => grid.setPage(grid.totalPages)} disabled={grid.page >= grid.totalPages}>»</button>
      </nav>
      <label className="anv-grid-meta">
        Rows
        <select className="anv-grid-pagesize" aria-label="Rows per page" value={grid.pageSize} onChange={(e) => grid.setPageSize(Number(e.target.value))}>
          {pageSizeOptions.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
    </div>
  );

  const summary = pageSummary ? pageSummary(grid.rows) : null;

  return (
    <div ref={wrapRef} className="anv-grid-wrap" style={palette as CSSProperties}>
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
            {summary ? (
              <tfoot>
                <tr>
                  {selection !== 'none' ? <td style={{ padding: `${spacing[2]}px ${spacing[3]}px` }} /> : null}
                  {source.columns.map((col, ci) => (
                    <td key={col.key} style={{ textAlign: col.align ?? 'left', padding: `${spacing[2]}px ${spacing[3]}px`, whiteSpace: 'nowrap' }}>
                      {summary[col.key] ?? (ci === 0 ? 'Page total' : '')}
                    </td>
                  ))}
                  {rowActions?.length ? <td style={{ padding: `${spacing[2]}px ${spacing[3]}px` }} /> : null}
                </tr>
              </tfoot>
            ) : null}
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

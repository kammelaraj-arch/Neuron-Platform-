'use client';

// DataGrid — the default table control: search + sortable columns + paging, built in.
// "Just change the data source": pass a different `source` (columns + rows) and the
// same behaviour applies. All logic is the headless useDataGrid hook in @anvaya/ui-core;
// this is the render skin only.

import type { ReactNode } from 'react';
import type { ColumnDef, GridDataSource } from '@anvaya/ui-core';
import { useDataGrid } from '@anvaya/ui-core';
import { colors, spacing } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';

export interface DataGridProps<T> {
  source: GridDataSource<T>;
  pageSize?: number;
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Optional per-row key; defaults to the row index. */
  rowKey?: (row: T, index: number) => string;
  /** Optional custom cell renderer (e.g. to mask a sensitive column). */
  renderCell?: (row: T, column: ColumnDef<T>) => ReactNode;
  emptyLabel?: string;
}

function defaultCell<T>(row: T, col: ColumnDef<T>): ReactNode {
  const v = col.value ? col.value(row) : (row as Record<string, unknown>)[col.key];
  return v === null || v === undefined ? '—' : String(v);
}

export function DataGrid<T>({
  source,
  pageSize = 10,
  searchable = true,
  searchPlaceholder = 'Search…',
  rowKey,
  renderCell,
  emptyLabel = 'No matching rows',
}: DataGridProps<T>) {
  const grid = useDataGrid<T>({ source, pageSize });
  const cell = renderCell ?? defaultCell;

  return (
    <div style={{ border: `1px solid ${colors.neutral200}`, borderRadius: 10, overflow: 'hidden', background: '#fff' }}>
      {searchable ? (
        <div style={{ padding: spacing[2], borderBottom: `1px solid ${colors.neutral200}`, display: 'flex', alignItems: 'center', gap: spacing[2] }}>
          <Icon name="search" size={16} color={colors.neutral500} />
          <input
            type="search"
            aria-label="Search table"
            placeholder={searchPlaceholder}
            value={grid.search}
            onChange={(e) => grid.setSearch(e.target.value)}
            style={{ border: 'none', outline: 'none', fontSize: 14, flex: 1, color: colors.neutral900, background: 'transparent' }}
          />
          <span style={{ fontSize: 12, color: colors.neutral500 }}>{grid.total} rows</span>
        </div>
      ) : null}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
          <thead>
            <tr>
              {source.columns.map((col) => {
                const sortable = col.sortable !== false;
                const isSorted = grid.sortKey === col.key;
                const ariaSort = isSorted ? (grid.sortDir === 'asc' ? 'ascending' : 'descending') : 'none';
                return (
                  <th
                    key={col.key}
                    aria-sort={ariaSort}
                    style={{
                      textAlign: col.align ?? 'left',
                      padding: `${spacing[2]}px ${spacing[3]}px`,
                      borderBottom: `1px solid ${colors.neutral200}`,
                      color: colors.neutral600,
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      background: colors.neutral50,
                    }}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => grid.toggleSort(col.key)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'inherit', font: 'inherit', fontWeight: 600 }}
                      >
                        {col.header}
                        <span aria-hidden="true" style={{ color: isSorted ? colors.blue600 : colors.neutral300 }}>
                          {isSorted ? (grid.sortDir === 'asc' ? '▲' : '▼') : '↕'}
                        </span>
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {grid.rows.length === 0 ? (
              <tr>
                <td colSpan={source.columns.length} style={{ padding: spacing[4], textAlign: 'center', color: colors.neutral500 }}>
                  {emptyLabel}
                </td>
              </tr>
            ) : (
              grid.rows.map((row, i) => (
                <tr key={rowKey ? rowKey(row, i) : i}>
                  {source.columns.map((col) => (
                    <td
                      key={col.key}
                      style={{
                        textAlign: col.align ?? 'left',
                        padding: `${spacing[2]}px ${spacing[3]}px`,
                        borderBottom: `1px solid ${colors.neutral100}`,
                        color: colors.neutral900,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {cell(row, col)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: spacing[2], borderTop: `1px solid ${colors.neutral200}` }}>
        <span style={{ fontSize: 12, color: colors.neutral500 }}>
          Page {grid.page} of {grid.totalPages}
        </span>
        <div style={{ display: 'flex', gap: spacing[1] }}>
          <PagerButton label="Previous" disabled={grid.page <= 1} onClick={grid.prevPage} />
          <PagerButton label="Next" disabled={grid.page >= grid.totalPages} onClick={grid.nextPage} />
        </div>
      </div>
    </div>
  );
}

function PagerButton({ label, disabled, onClick }: { label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        fontSize: 13,
        padding: `${spacing[1]}px ${spacing[2]}px`,
        borderRadius: 7,
        border: `1px solid ${colors.neutral200}`,
        background: disabled ? colors.neutral50 : '#fff',
        color: disabled ? colors.neutral300 : colors.neutral700,
        cursor: disabled ? 'default' : 'pointer',
      }}
    >
      {label}
    </button>
  );
}

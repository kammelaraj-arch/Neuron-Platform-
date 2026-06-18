// Pure grid query engine: search → sort → paginate. No React, no I/O — fully
// unit-testable. The render layer (ui-web DataGrid) and the useDataGrid hook both
// call queryGrid; swapping the GridDataSource is all it takes to grid different data.

import type { ColumnDef, GridDataSource, GridQuery, GridResult, SortDirection } from './types';

function cellValue<T>(col: ColumnDef<T>, row: T): unknown {
  if (col.value) return col.value(row);
  return (row as Record<string, unknown>)[col.key];
}

function asText(v: unknown): string {
  if (v === null || v === undefined) return '';
  return String(v);
}

/** Case-insensitive substring match across all searchable columns. */
export function searchRows<T>(rows: T[], columns: ColumnDef<T>[], search: string): T[] {
  const q = search.trim().toLowerCase();
  if (!q) return rows;
  const cols = columns.filter((c) => c.searchable !== false);
  return rows.filter((row) =>
    cols.some((c) => asText(cellValue(c, row)).toLowerCase().includes(q)),
  );
}

/** Stable sort by a column. Numbers compare numerically; everything else as text. */
export function sortRows<T>(
  rows: T[],
  columns: ColumnDef<T>[],
  sortKey: string | null,
  dir: SortDirection,
): T[] {
  if (!sortKey) return rows;
  const col = columns.find((c) => c.key === sortKey);
  if (!col || col.sortable === false) return rows;
  const factor = dir === 'asc' ? 1 : -1;
  // index-tagged sort keeps it stable across engines
  return rows
    .map((row, i) => ({ row, i }))
    .sort((a, b) => {
      const av = cellValue(col, a.row);
      const bv = cellValue(col, b.row);
      let cmp: number;
      if (typeof av === 'number' && typeof bv === 'number') {
        cmp = av - bv;
      } else {
        cmp = asText(av).localeCompare(asText(bv), undefined, { numeric: true, sensitivity: 'base' });
      }
      return cmp !== 0 ? cmp * factor : a.i - b.i;
    })
    .map((x) => x.row);
}

export function totalPages(total: number, pageSize: number): number {
  if (pageSize <= 0) return 1;
  return Math.max(1, Math.ceil(total / pageSize));
}

/** Run the full pipeline; clamps the page into range so callers can't over/underflow. */
export function queryGrid<T>(source: GridDataSource<T>, query: GridQuery): GridResult<T> {
  const filtered = searchRows(source.rows, source.columns, query.search);
  const sorted = sortRows(filtered, source.columns, query.sortKey, query.sortDir);
  const total = sorted.length;
  const pages = totalPages(total, query.pageSize);
  const page = Math.min(Math.max(1, query.page), pages);
  const start = (page - 1) * query.pageSize;
  const rows = sorted.slice(start, start + query.pageSize);
  return { rows, total, totalPages: pages, page, pageSize: query.pageSize };
}

/** Toggle helper: clicking a column header cycles asc → desc (and selects the column). */
export function nextSort(
  current: { sortKey: string | null; sortDir: SortDirection },
  key: string,
): { sortKey: string; sortDir: SortDirection } {
  if (current.sortKey !== key) return { sortKey: key, sortDir: 'asc' };
  return { sortKey: key, sortDir: current.sortDir === 'asc' ? 'desc' : 'asc' };
}

// Headless data-grid types. A grid renders ANY data source: swap the source and the
// same paging / sorting / search behaviour applies. Generic over the row type.

export type SortDirection = 'asc' | 'desc';

export interface ColumnDef<T> {
  /** Stable key; also the default accessor when `value` is omitted. */
  key: string;
  header: string;
  /** Pull the cell's comparable/searchable value from a row. */
  value?: (row: T) => string | number | boolean | null | undefined;
  sortable?: boolean; // default true
  searchable?: boolean; // default true
  /** Display alignment hint for the render layer. */
  align?: 'left' | 'right' | 'center';
}

/** A data source is just columns + rows — "change the data source" = pass a new one. */
export interface GridDataSource<T> {
  columns: ColumnDef<T>[];
  rows: T[];
}

export interface GridQuery {
  search: string;
  sortKey: string | null;
  sortDir: SortDirection;
  page: number; // 1-based
  pageSize: number;
}

export interface GridResult<T> {
  rows: T[]; // current page, filtered + sorted
  total: number; // total matching rows (after search)
  totalPages: number;
  page: number; // clamped to [1, totalPages]
  pageSize: number;
}

export const DEFAULT_PAGE_SIZE = 10;

export function initialGridQuery(pageSize: number = DEFAULT_PAGE_SIZE): GridQuery {
  return { search: '', sortKey: null, sortDir: 'asc', page: 1, pageSize };
}

import { useMemo, useState } from 'react';
import type { GridDataSource, GridQuery, GridResult, SortDirection } from './types';
import { initialGridQuery, DEFAULT_PAGE_SIZE } from './types';
import { queryGrid, nextSort } from './grid';

export interface UseDataGridOptions<T> {
  source: GridDataSource<T>;
  pageSize?: number;
}

export interface UseDataGridReturn<T> extends GridResult<T> {
  search: string;
  sortKey: string | null;
  sortDir: SortDirection;
  setSearch: (s: string) => void;
  toggleSort: (key: string) => void;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  nextPage: () => void;
  prevPage: () => void;
}

/**
 * Headless data-grid hook: paging + sorting + search over an in-memory data source.
 * Render-agnostic — ui-web's DataGrid (and a future RN grid) consume this. To grid
 * different data, pass a different `source`; the query state resets via React keying
 * or by changing pageSize.
 */
export function useDataGrid<T>({ source, pageSize = DEFAULT_PAGE_SIZE }: UseDataGridOptions<T>): UseDataGridReturn<T> {
  const [query, setQuery] = useState<GridQuery>(() => initialGridQuery(pageSize));

  const result = useMemo(() => queryGrid(source, query), [source, query]);

  return {
    ...result,
    search: query.search,
    sortKey: query.sortKey,
    sortDir: query.sortDir,
    // searching resets to page 1 so results aren't hidden on a stale page
    setSearch: (s) => setQuery((q) => ({ ...q, search: s, page: 1 })),
    toggleSort: (key) => setQuery((q) => ({ ...q, ...nextSort(q, key), page: 1 })),
    setPage: (page) => setQuery((q) => ({ ...q, page })),
    // changing page size resets to page 1 so the offset stays valid
    setPageSize: (size) => setQuery((q) => ({ ...q, pageSize: size, page: 1 })),
    nextPage: () => setQuery((q) => ({ ...q, page: q.page + 1 })),
    prevPage: () => setQuery((q) => ({ ...q, page: Math.max(1, q.page - 1) })),
  };
}

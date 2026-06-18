import { describe, it, expect } from 'vitest';
import type { ColumnDef, GridDataSource } from './types';
import { searchRows, sortRows, totalPages, queryGrid, nextSort } from './grid';

interface Row {
  name: string;
  age: number;
  city: string;
}

const columns: ColumnDef<Row>[] = [
  { key: 'name', header: 'Name' },
  { key: 'age', header: 'Age' },
  { key: 'city', header: 'City', searchable: false },
];

const rows: Row[] = [
  { name: 'Asha', age: 34, city: 'Pune' },
  { name: 'Bina', age: 29, city: 'Delhi' },
  { name: 'Chandra', age: 41, city: 'Pune' },
  { name: 'Deepa', age: 29, city: 'Mumbai' },
];

const source: GridDataSource<Row> = { columns, rows };

describe('searchRows', () => {
  it('matches case-insensitively across searchable columns', () => {
    expect(searchRows(rows, columns, 'as').map((r) => r.name)).toEqual(['Asha']);
    expect(searchRows(rows, columns, '').length).toBe(4); // empty = all
  });
  it('ignores non-searchable columns (city)', () => {
    expect(searchRows(rows, columns, 'pune')).toHaveLength(0);
  });
});

describe('sortRows', () => {
  it('sorts numbers numerically asc/desc', () => {
    expect(sortRows(rows, columns, 'age', 'asc').map((r) => r.age)).toEqual([29, 29, 34, 41]);
    expect(sortRows(rows, columns, 'age', 'desc').map((r) => r.age)).toEqual([41, 34, 29, 29]);
  });
  it('is stable for equal keys (Bina before Deepa, both 29)', () => {
    expect(sortRows(rows, columns, 'age', 'asc').map((r) => r.name)).toEqual(['Bina', 'Deepa', 'Asha', 'Chandra']);
  });
  it('sorts text', () => {
    expect(sortRows(rows, columns, 'name', 'desc').map((r) => r.name)).toEqual(['Deepa', 'Chandra', 'Bina', 'Asha']);
  });
  it('no-ops without a sort key', () => {
    expect(sortRows(rows, columns, null, 'asc')).toEqual(rows);
  });
});

describe('totalPages', () => {
  it('computes pages and never returns < 1', () => {
    expect(totalPages(0, 10)).toBe(1);
    expect(totalPages(10, 10)).toBe(1);
    expect(totalPages(11, 10)).toBe(2);
    expect(totalPages(25, 10)).toBe(3);
  });
});

describe('queryGrid (full pipeline)', () => {
  it('search + sort + paginate together', () => {
    const r = queryGrid(source, { search: '', sortKey: 'age', sortDir: 'asc', page: 1, pageSize: 2 });
    expect(r.total).toBe(4);
    expect(r.totalPages).toBe(2);
    expect(r.rows.map((x) => x.age)).toEqual([29, 29]);
  });
  it('clamps an out-of-range page', () => {
    const r = queryGrid(source, { search: '', sortKey: null, sortDir: 'asc', page: 99, pageSize: 2 });
    expect(r.page).toBe(2); // clamped to last page
    expect(r.rows).toHaveLength(2);
  });
  it('search narrows total and pages', () => {
    const r = queryGrid(source, { search: 'a', sortKey: 'name', sortDir: 'asc', page: 1, pageSize: 10 });
    // names containing 'a': Asha, Bina, Chandra, Deepa -> all 4
    expect(r.total).toBe(4);
    const r2 = queryGrid(source, { search: 'chan', sortKey: null, sortDir: 'asc', page: 1, pageSize: 10 });
    expect(r2.total).toBe(1);
    expect(r2.rows[0]?.name).toBe('Chandra');
  });
});

describe('nextSort', () => {
  it('selects a new column ascending, then toggles', () => {
    expect(nextSort({ sortKey: null, sortDir: 'asc' }, 'name')).toEqual({ sortKey: 'name', sortDir: 'asc' });
    expect(nextSort({ sortKey: 'name', sortDir: 'asc' }, 'name')).toEqual({ sortKey: 'name', sortDir: 'desc' });
    expect(nextSort({ sortKey: 'name', sortDir: 'desc' }, 'name')).toEqual({ sortKey: 'name', sortDir: 'asc' });
    expect(nextSort({ sortKey: 'age', sortDir: 'desc' }, 'name')).toEqual({ sortKey: 'name', sortDir: 'asc' });
  });
});

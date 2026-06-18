import { describe, it, expect } from 'vitest';
import { toggleSelection, isAllSelected, toggleAll } from './selection';

describe('toggleSelection', () => {
  it("'none' selects nothing", () => {
    expect(toggleSelection([], 'a', 'none')).toEqual([]);
  });
  it("'single' keeps at most one (and toggles off)", () => {
    expect(toggleSelection([], 'a', 'single')).toEqual(['a']);
    expect(toggleSelection(['a'], 'b', 'single')).toEqual(['b']);
    expect(toggleSelection(['a'], 'a', 'single')).toEqual([]);
  });
  it("'multi' adds/removes", () => {
    expect(toggleSelection(['a'], 'b', 'multi')).toEqual(['a', 'b']);
    expect(toggleSelection(['a', 'b'], 'a', 'multi')).toEqual(['b']);
  });
});

describe('isAllSelected / toggleAll', () => {
  it('isAllSelected', () => {
    expect(isAllSelected([], [])).toBe(false);
    expect(isAllSelected(['a', 'b'], ['a'])).toBe(false);
    expect(isAllSelected(['a', 'b'], ['a', 'b'])).toBe(true);
  });
  it('toggleAll selects all then clears', () => {
    expect(toggleAll(['a', 'b'], [])).toEqual(['a', 'b']);
    expect(toggleAll(['a', 'b'], ['a', 'b'])).toEqual([]);
  });
});

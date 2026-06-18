// Row-selection logic for the grid — pure helpers + a thin React hook. Single or
// multi select; 'none' disables selection. Used by the DataGrid's checkbox/radio column.

import { useState } from 'react';

export type SelectionMode = 'none' | 'single' | 'multi';

/** Toggle a key in the selection per the mode (single keeps at most one). */
export function toggleSelection(selected: readonly string[], key: string, mode: SelectionMode): string[] {
  if (mode === 'none') return [];
  if (mode === 'single') return selected[0] === key ? [] : [key];
  return selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key];
}

/** Are all of `keys` currently selected (and at least one exists)? */
export function isAllSelected(keys: readonly string[], selected: readonly string[]): boolean {
  return keys.length > 0 && keys.every((k) => selected.includes(k));
}

/** Select-all toggle: clears if all selected, else selects every key. */
export function toggleAll(keys: readonly string[], selected: readonly string[]): string[] {
  return isAllSelected(keys, selected) ? [] : [...keys];
}

export interface UseGridSelection {
  mode: SelectionMode;
  selected: string[];
  isSelected: (key: string) => boolean;
  toggle: (key: string) => void;
  toggleAll: (keys: string[]) => void;
  clear: () => void;
  allSelected: (keys: string[]) => boolean;
}

export function useGridSelection(mode: SelectionMode = 'none'): UseGridSelection {
  const [selected, setSelected] = useState<string[]>([]);
  return {
    mode,
    selected,
    isSelected: (key) => selected.includes(key),
    toggle: (key) => setSelected((s) => toggleSelection(s, key, mode)),
    toggleAll: (keys) => setSelected((s) => toggleAll(keys, s)),
    clear: () => setSelected([]),
    allSelected: (keys) => isAllSelected(keys, selected),
  };
}

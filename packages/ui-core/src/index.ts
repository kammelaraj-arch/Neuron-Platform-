// @anvaya/ui-core — headless logic, pure functions and React hooks.
// Peer dependency: react only. No react-dom, no DOM types.
// This package is reused by ui-web (React/Next.js) and future ui-mobile (React Native).

// Reveal state machine (pure — no React)
export { revealReducer, initialRevealState } from './reveal/reducer';
export type { RevealState, RevealAction } from './reveal/types';

// Policy resolution (pure)
export { resolveFieldPolicy } from './policy/resolve-field-policy';
export type { FieldPolicy } from './policy/resolve-field-policy';

// Validation (pure)
export { validateField } from './validation/validate-field';

// Formatting (pure)
export { formatFieldValue } from './formatting/format-field-value';

// Audit (pure)
export { createAuditEvent } from './audit/create-audit-event';

// Data grid (headless: search → sort → paginate over any data source)
export { searchRows, sortRows, totalPages, queryGrid, nextSort } from './grid/grid';
export { useDataGrid } from './grid/use-data-grid';
export { toggleSelection, isAllSelected, toggleAll, useGridSelection } from './grid/selection';
export type { SelectionMode, UseGridSelection } from './grid/selection';
export { initialGridQuery, DEFAULT_PAGE_SIZE } from './grid/types';
export type { ColumnDef, GridDataSource, GridQuery, GridResult, SortDirection } from './grid/types';
export type { UseDataGridOptions, UseDataGridReturn } from './grid/use-data-grid';

// React hooks
export { useFieldPolicy } from './hooks/use-field-policy';
export { useReveal } from './hooks/use-reveal';
export type { UseRevealOptions, UseRevealReturn } from './hooks/use-reveal';
export { useValidation, useIsValid } from './hooks/use-validation';
export { useFormatting } from './hooks/use-formatting';
export { useAudit } from './hooks/use-audit';
export type { UseAuditOptions, EmitAuditFn } from './hooks/use-audit';

// @anvaya/ui-web — React render skin. Peer deps: react, react-dom.
// Rendering only — all security/audit/reveal logic lives in @anvaya/ui-core.

// Theme
export { ThemeProvider, useTheme } from './theme/ThemeProvider';
export type { ThemeProviderProps } from './theme/ThemeProvider';

// Primitives
export { Box, Stack, Text } from './primitives/primitives';
export type { BoxProps, StackProps, TextProps } from './primitives/primitives';
export { Icon, iconPaths } from './primitives/Icon';
export type { IconName, IconProps } from './primitives/Icon';

// a11y
export { VisuallyHidden } from './a11y/VisuallyHidden';

// States
export { LoadingState, EmptyState, ErrorState } from './states/states';
export type { EmptyStateProps, ErrorStateProps } from './states/states';

// Sensitivity family (the flagship)
export { SensitivityBorder, tierIcon } from './sensitivity/SensitivityBorder';
export type { SensitivityBorderProps } from './sensitivity/SensitivityBorder';
// Re-export the security-level → tier mapping so renderers can pick the tier icon
// without a direct design-tokens dependency.
export { securityLevelToTier } from '@anvaya/design-tokens';
export { SensitivityLabel, PermissionBadge, AuditBadge, VerifiedField } from './sensitivity/indicators';
export { MaskedField, RedactedField } from './sensitivity/masked';
export type { MaskedFieldProps } from './sensitivity/masked';
export { ProvenancePopover } from './sensitivity/ProvenancePopover';
export type { ProvenancePopoverProps } from './sensitivity/ProvenancePopover';
export { RevealStepUpModal } from './sensitivity/RevealStepUpModal';
export type { RevealStepUpModalProps } from './sensitivity/RevealStepUpModal';
export { SensitivityField } from './sensitivity/SensitivityField';
export type { SensitivityFieldProps } from './sensitivity/SensitivityField';

// Data grid (default table control: search + sort + paging; swap the data source)
export { DataGrid, gridThemes } from './data/DataGrid';
export type { DataGridProps, GridPalette, GridThemeName, RowAction } from './data/DataGrid';

// Metadata-driven input controls (single-line text, date, dropdown, checkbox, radio)
export { TextControl, PhoneControl, EmailControl, DateFieldControl, DropdownControl, CheckboxControl, RadioGroupControl } from './controls/inputs';
export type { ControlBodyProps } from './controls/inputs';
// File / image upload + address (search + manual override + GPS)
export { FileUploadControl, ImageUploadControl, AddressControl, DocumentUploadControl } from './controls/media';
export type { PickedDoc } from './controls/media';

export { CompanyControl } from './controls/company';
// Typeahead / FK-lookup reference picker (table or list matches + create-new)
export { TypeaheadControl } from './controls/typeahead';
// Multi-line text + rich-text editor
export { MultiLineTextControl, RichTextControl } from './controls/text';
// Segmented control (tabs / single-select switcher)
export { SegmentedControl } from './controls/segmented';
export type { SegmentedControlProps, SegmentOption } from './controls/segmented';
// Contact points (repeatable, labelled, multi-valued emails/phones)
export { ContactPointsControl } from './controls/contact-points';
export type { ContactPointsControlProps, ContactPoint } from './controls/contact-points';

// PersonCard — reusable modern person tile (photo + badges) for rosters/cards.
export { PersonCard } from './controls/person-card';
export type { PersonCardProps, PersonCardBadge, PersonCardTone } from './controls/person-card';

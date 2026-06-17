// OneFabric Catalog — presentation layer (metadata-driven UI generation).
//
// Adapted from the legacy platform's sys_forms / sys_form_fields / sys_controls
// / sys_menu tables. This is the input model the @anvaya/metadata-renderer
// consumes to assemble forms, detail/search/quick views and navigation — no
// hand-coded screens. Structure only; instances are authored/served by OneFabric.

import type { CatalogRecordBase } from './catalog';
import type { ControlType } from './metadata';

// --- What a form-field does for the user (legacy sys_form_fields.action). ---
export const FormFieldAction = {
  edit: 'edit', // editable input
  select: 'select', // pick from a related entity (FK lookup)
  view: 'view', // read-only display
} as const;
export type FormFieldAction = (typeof FormFieldAction)[keyof typeof FormFieldAction];

// --- A generated screen bound to a primary entity (legacy `sys_forms`). ---
export interface FormDefinition extends CatalogRecordBase {
  primaryEntityId: string; // legacy primary_entity_id
  displayName: string;
  crudEnabled: boolean; // legacy crud_enabled
  readOnly: boolean; // legacy read_only
  /** Named action this form fulfils, e.g. 'manage_users'. */
  action?: string;
  defaultPage?: string; // legacy default_page
  layoutTemplateId?: string; // legacy default_layout_template_id
}

// --- A field placed on a form, with layout + grouping (legacy `sys_form_fields`). ---
export interface FormFieldDefinition extends CatalogRecordBase {
  formId: string;
  entityFieldId: string; // legacy entity_field_id -> CatalogField
  displayName: string;
  action?: FormFieldAction;
  groupName?: string; // legacy group_name (fieldset)
  groupNumber?: number;
  sequence: number;
  layoutSection: string; // legacy layout_section, e.g. 'main'
  layoutColumn: number; // legacy layout_column
}

// --- The concrete control rendered for a form-field (legacy `sys_controls`). ---
// legacy control_type values (textbox/passwordbox/dropdown) map onto our
// ControlType (text/secureText/dropdown); `properties` carries placeholder,
// `source` for dropdowns, etc.
export interface ControlDefinition extends CatalogRecordBase {
  formFieldId: string;
  controlType: ControlType;
  properties?: Record<string, unknown>; // legacy properties JSON
  sequence: number;
}

// --- Navigation tree (legacy `sys_menu`), hierarchical via parentId. ---
export interface MenuItem extends CatalogRecordBase {
  name: string;
  displayName: string;
  entityId?: string; // legacy entity_id this menu opens
  code?: string;
  parentId?: string; // legacy parent_id — nested menus
  url?: string;
  icon?: string;
  defaultSearchPage?: string; // legacy default_search_page
  defaultCreatePage?: string; // legacy default_create_page
  sequence: number;
}

// --- The presentation bundle for a workspace (forms + their fields + controls + menus). ---
export interface PresentationBundle {
  forms: FormDefinition[];
  formFields: FormFieldDefinition[];
  controls: ControlDefinition[];
  menu: MenuItem[];
}

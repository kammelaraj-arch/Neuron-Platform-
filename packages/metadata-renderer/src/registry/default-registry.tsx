import type { ControlType } from '@anvaya/contracts';
import {
  PhoneControl,
  EmailControl,
  DateFieldControl,
  DropdownControl,
  CheckboxControl,
  RadioGroupControl,
  FileUploadControl,
  ImageUploadControl,
  AddressControl,
  CompanyControl,
  TypeaheadControl,
  MultiLineTextControl,
  RichTextControl,
} from '@anvaya/ui-web';
import type { ControlRegistry, ControlRenderer } from './control-registry';
import { createRegistry } from './control-registry';
import { BasicField } from '../components/BasicField';

// Plain text-ish controls render via BasicField; richer controls have dedicated
// renderers. Sensitive fields never reach the registry — MetadataField routes them to
// ui-web's SensitivityField so reveal/audit can't be bypassed.
const BASIC_CONTROL_TYPES: ControlType[] = [
  'text',
  'secureText',
  'tagEditor',
];

// Controlled controls receive value/onChange when MetadataField is used in a form that
// collects values; otherwise they fall back to uncontrolled display (the gallery).
const ctl = (v: unknown, on?: (x: unknown) => void) =>
  (on !== undefined ? { value: v, onChange: on } : {});

const phone: ControlRenderer = ({ contract, value, onChange }) => <PhoneControl contract={contract} {...ctl(value, onChange)} />;
const email: ControlRenderer = ({ contract, value, onChange }) => <EmailControl contract={contract} {...ctl(value, onChange)} />;
const date: ControlRenderer = ({ contract, value, onChange }) => <DateFieldControl contract={contract} {...ctl(value, onChange)} />;
const dropdown: ControlRenderer = ({ contract, value, onChange }) => <DropdownControl contract={contract} {...ctl(value, onChange)} />;
const checkbox: ControlRenderer = ({ contract, value, onChange }) => <CheckboxControl contract={contract} {...ctl(value, onChange)} />;
const radio: ControlRenderer = ({ contract, value, onChange }) => <RadioGroupControl contract={contract} {...ctl(value, onChange)} />;
const file: ControlRenderer = ({ contract }) => <FileUploadControl contract={contract} />;
const image: ControlRenderer = ({ contract, value, onChange }) => <ImageUploadControl contract={contract} {...ctl(value, onChange)} />;
const address: ControlRenderer = ({ contract, value, onChange }) => <AddressControl contract={contract} {...ctl(value, onChange)} />;
const company: ControlRenderer = ({ contract, value, onChange }) => <CompanyControl contract={contract} {...ctl(value, onChange)} />;
const typeahead: ControlRenderer = ({ contract }) => <TypeaheadControl contract={contract} />;
const multiline: ControlRenderer = ({ contract, value, onChange }) => <MultiLineTextControl contract={contract} {...ctl(value, onChange)} />;
const richText: ControlRenderer = ({ contract }) => <RichTextControl contract={contract} />;

// The canonical entry list — every control id the default control-library registry
// renders. This is the SINGLE source of truth: the registry is built from it, and admin
// surfaces (Entity Model / Entity Authoring) read their "Control type" options from it, so
// a field can only ever be assigned a control that actually exists in the control library.
const DEFAULT_ENTRIES: Array<[ControlType, ControlRenderer]> = [
  ...BASIC_CONTROL_TYPES.map((t) => [t, BasicField as ControlRenderer] as [ControlType, ControlRenderer]),
  ['phone', phone],
  ['email', email],
  ['date', date],
  ['secureDate', date],
  ['dropdown', dropdown],
  ['multiSelect', dropdown],
  ['toggle', checkbox],
  ['checkbox', checkbox],
  ['radioGroup', radio],
  ['fileUpload', file],
  ['imageUpload', image],
  ['address', address],
  ['company', company],
  ['typeahead', typeahead],
  ['multilineText', multiline],
  ['richText', richText],
];

export function createDefaultRegistry(): ControlRegistry {
  return createRegistry(DEFAULT_ENTRIES);
}

/** Human-readable labels for the registered control ids (for admin dropdowns). */
export const CONTROL_TYPE_LABELS: Partial<Record<ControlType, string>> = {
  text: 'Text',
  secureText: 'Secure text',
  tagEditor: 'Tag editor',
  phone: 'Phone',
  email: 'Email',
  date: 'Date (day · month · year)',
  secureDate: 'Secure date',
  dropdown: 'Dropdown (select)',
  multiSelect: 'Multi-select',
  toggle: 'Toggle',
  checkbox: 'Checkbox',
  radioGroup: 'Radio group',
  fileUpload: 'File upload',
  imageUpload: 'Image / photo upload',
  address: 'Address (search & select)',
  company: 'Company (search & select)',
  typeahead: 'Typeahead',
  multilineText: 'Multi-line text',
  richText: 'Rich text',
};

/** The control ids the default control library registers — the ONLY values a field's
 *  attached control may take. Derived from the registry entries (no drift). */
export const DEFAULT_CONTROL_TYPE_IDS: ControlType[] = DEFAULT_ENTRIES.map(([id]) => id);

/** Control ids with their display labels, for populating a "Control type" selector. */
export const DEFAULT_CONTROL_TYPE_OPTIONS: Array<{ id: ControlType; label: string }> =
  DEFAULT_CONTROL_TYPE_IDS.map((id) => ({ id, label: CONTROL_TYPE_LABELS[id] ?? id }));

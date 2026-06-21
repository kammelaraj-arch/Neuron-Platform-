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
const typeahead: ControlRenderer = ({ contract }) => <TypeaheadControl contract={contract} />;
const multiline: ControlRenderer = ({ contract, value, onChange }) => <MultiLineTextControl contract={contract} {...ctl(value, onChange)} />;
const richText: ControlRenderer = ({ contract }) => <RichTextControl contract={contract} />;

export function createDefaultRegistry(): ControlRegistry {
  const basic: ControlRenderer = BasicField;
  return createRegistry([
    ...BASIC_CONTROL_TYPES.map((t) => [t, basic] as [ControlType, ControlRenderer]),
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
    ['typeahead', typeahead],
    ['multilineText', multiline],
    ['richText', richText],
  ]);
}

import type { ControlType } from '@anvaya/contracts';
import {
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

const date: ControlRenderer = ({ contract }) => <DateFieldControl contract={contract} />;
const dropdown: ControlRenderer = ({ contract }) => <DropdownControl contract={contract} />;
const checkbox: ControlRenderer = ({ contract }) => <CheckboxControl contract={contract} />;
const radio: ControlRenderer = ({ contract }) => <RadioGroupControl contract={contract} />;
const file: ControlRenderer = ({ contract }) => <FileUploadControl contract={contract} />;
const image: ControlRenderer = ({ contract }) => <ImageUploadControl contract={contract} />;
const address: ControlRenderer = ({ contract }) => <AddressControl contract={contract} />;
const typeahead: ControlRenderer = ({ contract }) => <TypeaheadControl contract={contract} />;
const multiline: ControlRenderer = ({ contract }) => <MultiLineTextControl contract={contract} />;
const richText: ControlRenderer = ({ contract }) => <RichTextControl contract={contract} />;

export function createDefaultRegistry(): ControlRegistry {
  const basic: ControlRenderer = BasicField;
  return createRegistry([
    ...BASIC_CONTROL_TYPES.map((t) => [t, basic] as [ControlType, ControlRenderer]),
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

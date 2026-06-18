import type { ControlType } from '@anvaya/contracts';
import { DateFieldControl, DropdownControl, CheckboxControl, RadioGroupControl } from '@anvaya/ui-web';
import type { ControlRegistry, ControlRenderer } from './control-registry';
import { createRegistry } from './control-registry';
import { BasicField } from '../components/BasicField';

// Plain text-ish controls render via BasicField; richer controls have dedicated
// renderers. Sensitive fields never reach the registry — MetadataField routes them to
// ui-web's SensitivityField so reveal/audit can't be bypassed.
const BASIC_CONTROL_TYPES: ControlType[] = [
  'text',
  'secureText',
  'typeahead',
  'richText',
  'tagEditor',
];

const date: ControlRenderer = ({ contract }) => <DateFieldControl contract={contract} />;
const dropdown: ControlRenderer = ({ contract }) => <DropdownControl contract={contract} />;
const checkbox: ControlRenderer = ({ contract }) => <CheckboxControl contract={contract} />;
const radio: ControlRenderer = ({ contract }) => <RadioGroupControl contract={contract} />;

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
    ['fileUpload', basic],
  ]);
}

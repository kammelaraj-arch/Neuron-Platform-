import type { ControlType } from '@anvaya/contracts';
import type { ControlRegistry, ControlRenderer } from './control-registry';
import { createRegistry } from './control-registry';
import { BasicField } from '../components/BasicField';

// Non-sensitive controls all render via BasicField for now (rich inputs land with
// catalog groups 3–6). Sensitive fields never reach the registry — MetadataField
// routes them to ui-web's SensitivityField so reveal/audit can't be bypassed.
const BASIC_CONTROL_TYPES: ControlType[] = [
  'text',
  'secureText',
  'date',
  'secureDate',
  'dropdown',
  'multiSelect',
  'typeahead',
  'toggle',
  'checkbox',
  'radioGroup',
  'richText',
  'tagEditor',
  'fileUpload',
];

export function createDefaultRegistry(): ControlRegistry {
  const basic: ControlRenderer = BasicField;
  return createRegistry(BASIC_CONTROL_TYPES.map((t) => [t, basic]));
}

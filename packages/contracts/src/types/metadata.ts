import type { ValidationRule } from './validation';
import type { Classification } from './classification';
import type { Jurisdiction, LocaleContext } from './jurisdiction';

export const ControlType = {
  text: 'text',
  secureText: 'secureText',
  phone: 'phone',
  email: 'email',
  date: 'date',
  secureDate: 'secureDate',
  dropdown: 'dropdown',
  multiSelect: 'multiSelect',
  typeahead: 'typeahead',
  toggle: 'toggle',
  checkbox: 'checkbox',
  radioGroup: 'radioGroup',
  richText: 'richText',
  multilineText: 'multilineText',
  tagEditor: 'tagEditor',
  fileUpload: 'fileUpload',
  imageUpload: 'imageUpload',
  address: 'address',
  company: 'company',
  sensitivityField: 'sensitivityField',
} as const;
export type ControlType = (typeof ControlType)[keyof typeof ControlType];

export interface FieldMetadata {
  fieldName: string;
  label: string; // pre-localized by server
  controlType: ControlType;
  classification: Classification;
  jurisdiction: Jurisdiction;
  localeContext: LocaleContext;
  validation: ValidationRule[];
  required: boolean;
  readOnly: boolean;
}

export interface CatalogMetadata {
  entityType: string;
  circleId: string;
  fields: FieldMetadata[];
}

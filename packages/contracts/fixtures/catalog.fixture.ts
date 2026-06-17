// FIXTURES ONLY — never import this in production code.
// A small synthetic OneFabric catalog + presentation bundle for a "person" entity,
// used by metadata-renderer integration tests. Contains NO real data.

import type {
  CatalogRecordBase,
  CatalogEntity,
  CatalogField,
  FormDefinition,
  FormFieldDefinition,
  ControlDefinition,
} from '../src/index';
import {
  fixtureClassificationPublic,
  fixtureClassificationPersonal,
  fixtureClassificationSecret,
} from './classification.fixture';

const T = 1700000000000;
const rec = (id: string): CatalogRecordBase => ({
  id,
  isActive: true,
  status: 'active',
  createdAt: T,
  updatedAt: T,
});

export const fixturePersonEntity: CatalogEntity = {
  ...rec('e_person'),
  name: 'person',
  displayName: 'Person',
  dataSourceId: 'ds_internal',
  pkField: 'id',
  kind: 'primary',
  defaultClassification: fixtureClassificationPersonal,
  auditEnabled: true,
};

export const fixtureFieldFullName: CatalogField = {
  ...rec('f_full_name'),
  entityId: 'e_person',
  name: 'full_name',
  displayName: 'Full Name',
  dataType: 'string',
  nullable: false,
  isPrimaryKey: false,
  isForeignKey: false,
  classification: fixtureClassificationPublic,
  isRequired: true,
  isReadOnly: false,
  criticality: 'medium',
  search: { quickSearchable: true, advancedSearchable: true, quickView: true },
};

export const fixtureFieldMobile: CatalogField = {
  ...rec('f_mobile'),
  entityId: 'e_person',
  name: 'mobile',
  displayName: 'Mobile Number',
  dataType: 'string',
  nullable: true,
  isPrimaryKey: false,
  isForeignKey: false,
  classification: fixtureClassificationPersonal,
  isRequired: false,
  isReadOnly: false,
  criticality: 'high',
  search: { quickSearchable: false, advancedSearchable: true, quickView: false },
};

export const fixtureFieldSsn: CatalogField = {
  ...rec('f_ssn'),
  entityId: 'e_person',
  name: 'ssn',
  displayName: 'Social Security Number',
  dataType: 'string',
  nullable: true,
  isPrimaryKey: false,
  isForeignKey: false,
  classification: fixtureClassificationSecret,
  isRequired: false,
  isReadOnly: true,
  criticality: 'critical',
  search: { quickSearchable: false, advancedSearchable: false, quickView: false },
};

export const fixturePersonFields: CatalogField[] = [
  fixtureFieldFullName,
  fixtureFieldMobile,
  fixtureFieldSsn,
];

export const fixturePersonForm: FormDefinition = {
  ...rec('form_person'),
  primaryEntityId: 'e_person',
  displayName: 'Person Details',
  crudEnabled: true,
  readOnly: false,
};

export const fixturePersonFormFields: FormFieldDefinition[] = [
  {
    ...rec('ff_full_name'),
    formId: 'form_person',
    entityFieldId: 'f_full_name',
    displayName: 'Full Name',
    action: 'edit',
    sequence: 1,
    layoutSection: 'main',
    layoutColumn: 1,
  },
  {
    ...rec('ff_mobile'),
    formId: 'form_person',
    entityFieldId: 'f_mobile',
    displayName: 'Mobile Number',
    action: 'edit',
    sequence: 2,
    layoutSection: 'main',
    layoutColumn: 1,
  },
  {
    ...rec('ff_ssn'),
    formId: 'form_person',
    entityFieldId: 'f_ssn',
    displayName: 'Social Security Number',
    action: 'view',
    sequence: 3,
    layoutSection: 'main',
    layoutColumn: 1,
  },
];

export const fixturePersonControls: ControlDefinition[] = [
  { ...rec('c_full_name'), formFieldId: 'ff_full_name', controlType: 'text', sequence: 1 },
  { ...rec('c_mobile'), formFieldId: 'ff_mobile', controlType: 'secureText', sequence: 2 },
  { ...rec('c_ssn'), formFieldId: 'ff_ssn', controlType: 'secureText', sequence: 3 },
];

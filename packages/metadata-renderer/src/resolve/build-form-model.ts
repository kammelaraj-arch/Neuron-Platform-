import type {
  ControlContract,
  CatalogField,
  FormDefinition,
  FormFieldDefinition,
  ControlDefinition,
  ValidationPattern,
} from '@anvaya/contracts';
import type { ResolveControlInput } from './resolve-control';
import { resolveControl } from './resolve-control';

// One field placed on a form, resolved + ready to render.
export interface FieldRenderModel {
  formFieldId: string;
  contract: ControlContract;
  properties?: Record<string, unknown>;
  layoutSection: string;
  layoutColumn: number;
  sequence: number;
}

export interface FormRenderModel {
  formId: string;
  title: string;
  readOnly: boolean;
  fields: FieldRenderModel[]; // ordered by section → column → sequence
}

export interface BuildFormModelArgs {
  form: FormDefinition;
  formFields: FormFieldDefinition[];
  controls: ControlDefinition[];
  fields: CatalogField[];
  /** Shared validation-pattern registry — control regex/format derive from this. */
  validationPatterns?: ValidationPattern[];
  /** Supplies the server's per-record decision/data for a field (injected). */
  resolveInput: (field: CatalogField) => ResolveControlInput;
}

/**
 * Assembles an ordered, permission-aware render model from catalog + presentation
 * metadata. Pure — no React, fully unit-testable. Permission decisions come from
 * `resolveInput` (the server); this never decides access itself.
 */
export function buildFormModel(args: BuildFormModelArgs): FormRenderModel {
  const fieldById = new Map(args.fields.map((f) => [f.id, f]));
  const controlByFormField = new Map(args.controls.map((c) => [c.formFieldId, c]));

  const items: FieldRenderModel[] = args.formFields
    .map((ff): FieldRenderModel | null => {
      const field = fieldById.get(ff.entityFieldId);
      if (!field) return null;
      const contract = resolveControl(field, args.resolveInput(field), {
        ...(args.validationPatterns ? { validationPatterns: args.validationPatterns } : {}),
      });
      const control = controlByFormField.get(ff.id);
      return {
        formFieldId: ff.id,
        contract,
        ...(control?.properties ? { properties: control.properties } : {}),
        layoutSection: ff.layoutSection,
        layoutColumn: ff.layoutColumn,
        sequence: ff.sequence,
      };
    })
    .filter((x): x is FieldRenderModel => x !== null)
    .sort(
      (a, b) =>
        a.layoutSection.localeCompare(b.layoutSection) ||
        a.layoutColumn - b.layoutColumn ||
        a.sequence - b.sequence,
    );

  return {
    formId: args.form.id,
    title: args.form.displayName,
    readOnly: args.form.readOnly,
    fields: items,
  };
}

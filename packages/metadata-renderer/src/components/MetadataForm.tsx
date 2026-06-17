import { useMemo } from 'react';
import type { FormRenderModel } from '../resolve/build-form-model';
import type { ControlRegistry } from '../registry/control-registry';
import { createDefaultRegistry } from '../registry/default-registry';
import { MetadataField } from './MetadataField';

export interface MetadataFormProps {
  model: FormRenderModel;
  circleId: string;
  registry?: ControlRegistry;
}

/**
 * Renders a whole form from a FormRenderModel — fields grouped by layout section
 * and column, in catalog order. No screen is hand-coded: everything comes from
 * OneFabric catalog + presentation metadata.
 */
export function MetadataForm({ model, circleId, registry }: MetadataFormProps) {
  const reg = useMemo(() => registry ?? createDefaultRegistry(), [registry]);

  // Group fields by layout section, preserving first-seen order.
  const sections: Array<{ name: string; fields: FormRenderModel['fields'] }> = [];
  for (const f of model.fields) {
    let section = sections.find((s) => s.name === f.layoutSection);
    if (!section) {
      section = { name: f.layoutSection, fields: [] };
      sections.push(section);
    }
    section.fields.push(f);
  }

  return (
    <form aria-label={model.title} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {sections.map((section) => (
        <fieldset
          key={section.name}
          style={{ display: 'flex', flexDirection: 'column', gap: 12, border: 'none', padding: 0 }}
        >
          {section.fields.map((f) => (
            <MetadataField
              key={f.formFieldId}
              contract={f.contract}
              circleId={circleId}
              registry={reg}
            />
          ))}
        </fieldset>
      ))}
    </form>
  );
}

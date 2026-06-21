// @anvaya/metadata-renderer — builds permission-aware screens from OneFabric
// catalog + presentation metadata. Peers: react, react-dom.

// Resolution (pure)
export { resolveControl, deriveControlType } from './resolve/resolve-control';
export type { ResolveControlInput, ResolveControlContext } from './resolve/resolve-control';
export { buildFormModel } from './resolve/build-form-model';
export type { FormRenderModel, FieldRenderModel, BuildFormModelArgs } from './resolve/build-form-model';

// Registry
export { createRegistry, resolveControlRenderer } from './registry/control-registry';
export type { ControlRegistry, ControlRenderer, ControlRendererProps } from './registry/control-registry';
export {
  createDefaultRegistry,
  CONTROL_TYPE_LABELS,
  DEFAULT_CONTROL_TYPE_IDS,
  DEFAULT_CONTROL_TYPE_OPTIONS,
} from './registry/default-registry';

// Components
export { BasicField } from './components/BasicField';
export { FieldShell } from './components/FieldShell';
export type { FieldShellProps } from './components/FieldShell';
export { MetadataField } from './components/MetadataField';
export type { MetadataFieldProps } from './components/MetadataField';
export { MetadataForm } from './components/MetadataForm';
export type { MetadataFormProps } from './components/MetadataForm';

import type { ReactNode } from 'react';
import type { ControlContract, ControlType } from '@anvaya/contracts';

export interface ControlRendererProps {
  contract: ControlContract;
  circleId: string;
  /** Current value for controlled use (forms that collect/save values). */
  value?: unknown;
  /** Change handler — when present the control is controlled. */
  onChange?: (value: unknown) => void;
}

export type ControlRenderer = (props: ControlRendererProps) => ReactNode;

export type ControlRegistry = Map<ControlType, ControlRenderer>;

/** Build a registry from explicit entries (inversion of control). */
export function createRegistry(entries: Array<[ControlType, ControlRenderer]>): ControlRegistry {
  return new Map(entries);
}

/** Resolve a renderer for a control type, falling back when none is registered. */
export function resolveControlRenderer(
  registry: ControlRegistry,
  controlType: ControlType,
  fallback: ControlRenderer,
): ControlRenderer {
  return registry.get(controlType) ?? fallback;
}

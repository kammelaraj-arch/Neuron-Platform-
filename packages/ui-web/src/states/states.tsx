import type { ReactNode } from 'react';
import { colors, spacing } from '@anvaya/design-tokens';
import { Stack } from '../primitives/primitives';

// Real, first-class loading / empty / error states — no fake content.

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" style={{ padding: spacing[4], color: colors.neutral500 }}>
      {label}
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <Stack gap={2} align="center" style={{ padding: spacing[8], textAlign: 'center' }}>
      <strong style={{ color: colors.neutral800 }}>{title}</strong>
      {description ? <span style={{ color: colors.neutral500 }}>{description}</span> : null}
      {action}
    </Stack>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ title = 'Something went wrong', message, onRetry }: ErrorStateProps) {
  return (
    <Stack
      gap={2}
      align="center"
      role="alert"
      style={{ padding: spacing[6], textAlign: 'center', color: colors.red700 }}
    >
      <strong>{title}</strong>
      <span style={{ color: colors.neutral600 }}>{message}</span>
      {onRetry ? (
        <button type="button" onClick={onRetry} style={{ color: colors.blue600 }}>
          Try again
        </button>
      ) : null}
    </Stack>
  );
}

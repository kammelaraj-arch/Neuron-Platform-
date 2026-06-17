import { useCallback } from 'react';
import type { ControlContract, AuditEventType, AuditEvent } from '@anvaya/contracts';
import { createAuditEvent } from '../audit/create-audit-event';

export interface UseAuditOptions {
  contract: ControlContract;
  circleId: string;
}

export type EmitAuditFn = (
  type: AuditEventType,
  meta?: { purpose?: string; outcome?: AuditEvent['outcome'] },
) => void;

/**
 * React hook that provides a bound `emit` function for audit events.
 *
 * - Always stamps `at` via createAuditEvent (Date.now()).
 * - Calls contract.onAudit — never logs PII or plaintext values.
 * - The `emit` function is stable (useCallback) unless contract or circleId changes.
 */
export function useAudit({ contract, circleId }: UseAuditOptions): EmitAuditFn {
  return useCallback(
    (type: AuditEventType, meta?: { purpose?: string; outcome?: AuditEvent['outcome'] }) => {
      const event = createAuditEvent(type, contract, {
        circleId,
        purpose: meta?.purpose,
        outcome: meta?.outcome,
      });
      contract.onAudit(event);
    },
    [contract, circleId],
  );
}

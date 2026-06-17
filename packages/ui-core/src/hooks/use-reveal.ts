import { useReducer, useCallback } from 'react';
import type { ControlContract } from '@anvaya/contracts';
import type { RevealMethod } from '@anvaya/contracts';
import { revealReducer, initialRevealState } from '../reveal/reducer';
import type { RevealState } from '../reveal/types';
import { createAuditEvent } from '../audit/create-audit-event';

export interface UseRevealOptions {
  contract: ControlContract;
  circleId: string;
  purpose?: string;
}

export interface UseRevealReturn {
  state: RevealState;
  requestReveal: (method: RevealMethod) => Promise<void>;
  reset: () => void;
}

/**
 * React hook that manages the reveal state machine for a sensitive field.
 *
 * - Calls contract.onRevealRequest when a reveal is requested.
 * - Calls contract.onAudit for reveal/revealDenied events (no PII, no values).
 * - Never exposes the decryptedValue outside of the returned state object.
 */
export function useReveal({ contract, circleId, purpose }: UseRevealOptions): UseRevealReturn {
  const [state, dispatch] = useReducer(revealReducer, initialRevealState);

  const requestReveal = useCallback(
    async (method: RevealMethod): Promise<void> => {
      dispatch({ type: 'REQUEST_REVEAL', method });

      try {
        const outcome = await contract.onRevealRequest({
          fieldName: contract.fieldName,
          method,
          circleId,
          ...(purpose !== undefined ? { purpose } : {}),
        });

        if (outcome.status === 'revealed') {
          dispatch({ type: 'REVEAL_SUCCESS', outcome });
          contract.onAudit(
            createAuditEvent('reveal', contract, { circleId, purpose, outcome: 'success' }),
          );
        } else if (outcome.status === 'denied') {
          dispatch({ type: 'REVEAL_DENIED', outcome });
          contract.onAudit(
            createAuditEvent('revealDenied', contract, { circleId, purpose, outcome: 'denied' }),
          );
        } else {
          dispatch({ type: 'REVEAL_ERROR', outcome });
          contract.onAudit(
            createAuditEvent('revealDenied', contract, { circleId, purpose, outcome: 'error' }),
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        dispatch({ type: 'REVEAL_ERROR', outcome: { status: 'error', message } });
        contract.onAudit(
          createAuditEvent('revealDenied', contract, { circleId, purpose, outcome: 'error' }),
        );
      }
    },
    [contract, circleId, purpose],
  );

  const reset = useCallback(() => {
    dispatch({ type: 'RESET' });
  }, []);

  return { state, requestReveal, reset };
}

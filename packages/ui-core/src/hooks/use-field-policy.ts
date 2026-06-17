import { useMemo } from 'react';
import type { ControlContract } from '@anvaya/contracts';
import { resolveFieldPolicy } from '../policy/resolve-field-policy';
import type { FieldPolicy } from '../policy/resolve-field-policy';

/**
 * React hook that resolves the FieldPolicy for a given ControlContract.
 * Memoized — only re-computes when the contract reference changes.
 *
 * The server is the authority for permissions. This hook only reads, never writes.
 */
export function useFieldPolicy(contract: ControlContract): FieldPolicy {
  return useMemo(() => resolveFieldPolicy(contract), [contract]);
}

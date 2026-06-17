import type { AuditEventType, AuditEvent, ControlContract } from '@anvaya/contracts';

/**
 * Creates a structured AuditEvent.
 *
 * - Stamps `at` with Date.now() (client-side); the server will replace with an authoritative timestamp.
 * - NEVER includes plaintext field values or PII in the event.
 * - Only includes fieldName and permission metadata — not the value itself.
 */
export function createAuditEvent(
  type: AuditEventType,
  contract: Pick<ControlContract, 'fieldName' | 'permissions'>,
  meta: {
    circleId: string;
    // Allow explicit `undefined` (callers forward optional values directly);
    // the body still omits absent keys so the event never carries `undefined`.
    purpose?: string | undefined;
    outcome?: AuditEvent['outcome'] | undefined;
  },
): AuditEvent {
  return {
    type,
    fieldName: contract.fieldName,
    circleId: meta.circleId,
    at: Date.now(),
    ...(meta.purpose !== undefined ? { purpose: meta.purpose } : {}),
    ...(meta.outcome !== undefined ? { outcome: meta.outcome } : {}),
    // NOTE: contract.value is intentionally NOT included — never audit plaintext values
  };
}

// Field- and control-level audit + observability sink (client side).
//
// The control library emits structured AuditEvents (view / reveal / revealDenied / edit /
// …) through each field's ControlContract.onAudit hook. This sink gives those events a real
// destination: a structured, correlation-friendly observability log and a best-effort,
// non-blocking beacon to the server. By design an AuditEvent carries NO field values and NO
// PII (only fieldName / circleId / type / timestamp / outcome), so nothing sensitive is
// ever logged or transmitted here. The SERVER remains the authority — it enriches and
// persists the tamper-evident, hash-chained audit on the save mutation (AuditInterceptor on
// PATCH /persons etc.); these client events are the field/control-level telemetry layer.

import type { AuditEvent } from '@anvaya/contracts';

export function emitClientAudit(event: AuditEvent): void {
  const record = { ...event, source: 'control-library', emittedAt: new Date(event.at).toISOString() };
  // Observability: structured log (no values / no PII).
  try {
    if (typeof console !== 'undefined') console.info('[anvaya.field-audit]', record);
  } catch {
    /* logging must never throw */
  }
  // Best-effort, non-blocking telemetry beacon to the server (ignored if no endpoint /
  // unsupported). Never blocks the UI and never carries values.
  try {
    const base = process.env['NEXT_PUBLIC_API_URL'];
    if (base && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon(`${base}/ops/field-audit`, new Blob([JSON.stringify(record)], { type: 'application/json' }));
    }
  } catch {
    /* telemetry is best-effort */
  }
}

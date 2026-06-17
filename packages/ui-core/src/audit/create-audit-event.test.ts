import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createAuditEvent } from './create-audit-event';
import type { ControlContract } from '@anvaya/contracts';

const mockContract: Pick<ControlContract, 'fieldName' | 'permissions'> = {
  fieldName: 'test_field',
  permissions: {
    canView: true,
    canEdit: false,
    canShare: false,
    canExport: false,
    requiresStepUp: false,
    requiredRevealMethod: 'none',
  },
};

describe('createAuditEvent', () => {
  let now: number;

  beforeEach(() => {
    now = 1700000000000;
    vi.spyOn(Date, 'now').mockReturnValue(now);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates an audit event with the correct type', () => {
    const event = createAuditEvent('view', mockContract, { circleId: 'circle_123' });
    expect(event.type).toBe('view');
  });

  it('includes fieldName from the contract', () => {
    const event = createAuditEvent('view', mockContract, { circleId: 'circle_123' });
    expect(event.fieldName).toBe('test_field');
  });

  it('includes circleId from meta', () => {
    const event = createAuditEvent('reveal', mockContract, { circleId: 'circle_456' });
    expect(event.circleId).toBe('circle_456');
  });

  it('stamps at with Date.now()', () => {
    const event = createAuditEvent('view', mockContract, { circleId: 'circle_123' });
    expect(event.at).toBe(now);
  });

  it('includes purpose when provided', () => {
    const event = createAuditEvent('reveal', mockContract, {
      circleId: 'circle_123',
      purpose: 'Medical record access',
    });
    expect(event.purpose).toBe('Medical record access');
  });

  it('omits purpose key when not provided', () => {
    const event = createAuditEvent('view', mockContract, { circleId: 'circle_123' });
    expect('purpose' in event).toBe(false);
  });

  it('includes outcome when provided', () => {
    const event = createAuditEvent('reveal', mockContract, {
      circleId: 'circle_123',
      outcome: 'success',
    });
    expect(event.outcome).toBe('success');
  });

  it('omits outcome key when not provided', () => {
    const event = createAuditEvent('view', mockContract, { circleId: 'circle_123' });
    expect('outcome' in event).toBe(false);
  });

  it('does NOT include value or any plaintext data from contract', () => {
    const event = createAuditEvent('view', mockContract, { circleId: 'circle_123' });
    // The event should only have the documented fields — no value leakage
    const allowedKeys = new Set(['type', 'fieldName', 'circleId', 'at', 'purpose', 'outcome']);
    const eventKeys = Object.keys(event);
    for (const key of eventKeys) {
      expect(allowedKeys.has(key)).toBe(true);
    }
  });

  it('works for all AuditEventType values', () => {
    const types = ['view', 'reveal', 'revealDenied', 'edit', 'share', 'export', 'delete', 'revoke', 'breakGlass'] as const;
    for (const type of types) {
      const event = createAuditEvent(type, mockContract, { circleId: 'c1' });
      expect(event.type).toBe(type);
    }
  });
});

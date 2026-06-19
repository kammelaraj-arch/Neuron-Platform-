import { describe, it, expect } from 'vitest';
import { signSession, verifySession, parseSessionPayload } from './session';

describe('signed session', () => {
  it('round-trips and rejects tampering/wrong secret', () => {
    const t = signSession('u_1:IN', 'secret');
    expect(verifySession(t, 'secret')).toBe('u_1:IN');
    expect(verifySession(t, 'other-secret')).toBeNull();
    expect(verifySession(`${t}x`, 'secret')).toBeNull();
    expect(verifySession(undefined, 'secret')).toBeNull();
    expect(verifySession('nodot', 'secret')).toBeNull();
  });
});

describe('parseSessionPayload', () => {
  it('parses legacy two-part payloads (no active account)', () => {
    expect(parseSessionPayload('u_1:IN')).toEqual({ userId: 'u_1', region: 'IN' });
  });
  it('parses three-part payloads with the active circle', () => {
    expect(parseSessionPayload('u_1:UK:c_abc')).toEqual({ userId: 'u_1', region: 'UK', circleId: 'c_abc' });
  });
  it('rejects empty / malformed payloads', () => {
    expect(parseSessionPayload(null)).toBeNull();
    expect(parseSessionPayload('')).toBeNull();
    expect(parseSessionPayload('justuser')).toBeNull();
  });
});

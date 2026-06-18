import { describe, it, expect } from 'vitest';
import { signSession, verifySession } from './session';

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

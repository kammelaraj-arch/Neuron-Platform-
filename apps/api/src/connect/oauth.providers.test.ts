import { describe, it, expect } from 'vitest';
import { signState, verifyState, redirectUri } from './oauth.providers';

describe('OAuth state (CSRF binding)', () => {
  const secret = 'test-secret';

  it('round-trips with the BARE userId the callback must compare against', () => {
    const state = signState('google', 'u_4m4fy9qe', secret);
    expect(verifyState(state, 'google', 'u_4m4fy9qe', secret)).toBe(true);
  });

  it('rejects when the callback passes the FULL session payload instead of the bare userId', () => {
    // This is the exact bug that caused error:state — the callback used verifySession()'s full
    // payload (userId:region:circleId) as the userId. It must parse out the bare userId first.
    const state = signState('google', 'u_4m4fy9qe', secret);
    expect(verifyState(state, 'google', 'u_4m4fy9qe:UK:c_abc', secret)).toBe(false);
  });

  it('rejects a wrong provider, wrong user, wrong secret, or tampered state', () => {
    const state = signState('microsoft', 'u_1', secret);
    expect(verifyState(state, 'google', 'u_1', secret)).toBe(false);
    expect(verifyState(state, 'microsoft', 'u_2', secret)).toBe(false);
    expect(verifyState(state, 'microsoft', 'u_1', 'other-secret')).toBe(false);
    expect(verifyState(`${state}x`, 'microsoft', 'u_1', secret)).toBe(false);
    expect(verifyState(undefined, 'microsoft', 'u_1', secret)).toBe(false);
  });
});

describe('redirectUri (origin-only, no path doubling)', () => {
  it('builds the callback from a bare origin', () => {
    expect(redirectUri('google', 'https://api.anvaya.one')).toBe('https://api.anvaya.one/connect/google/callback');
  });

  it('ignores a trailing slash', () => {
    expect(redirectUri('microsoft', 'https://api.anvaya.one/')).toBe('https://api.anvaya.one/connect/microsoft/callback');
  });

  it('does NOT double the path when redirect_base is misconfigured with the full callback URL', () => {
    // The exact Microsoft bug: redirect_base set to the full callback URL produced
    // .../connect/microsoft/callback/connect/microsoft/callback. Origin-only prevents it.
    expect(redirectUri('microsoft', 'https://api.anvaya.one/connect/microsoft/callback'))
      .toBe('https://api.anvaya.one/connect/microsoft/callback');
    expect(redirectUri('google', 'https://api.anvaya.one/some/other/path'))
      .toBe('https://api.anvaya.one/connect/google/callback');
  });
});

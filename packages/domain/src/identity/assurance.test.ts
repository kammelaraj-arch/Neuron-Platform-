import { describe, it, expect } from 'vitest';
import { IdentityAssuranceLevel, VerificationMethod } from '@anvaya/contracts';
import { atLeastIAL, raiseAssurance, canProvisionAccount, assertedAssurance, levelForMethod } from './assurance';

describe('identity assurance (Principle 0)', () => {
  it('ranks levels', () => {
    expect(atLeastIAL(IdentityAssuranceLevel.contact_verified, IdentityAssuranceLevel.contact_verified)).toBe(true);
    expect(atLeastIAL(IdentityAssuranceLevel.asserted, IdentityAssuranceLevel.contact_verified)).toBe(false);
    expect(atLeastIAL(IdentityAssuranceLevel.identity_verified, IdentityAssuranceLevel.contact_verified)).toBe(true);
  });

  it('maps a method to the level it establishes', () => {
    expect(levelForMethod(VerificationMethod.email_link)).toBe(IdentityAssuranceLevel.contact_verified);
    expect(levelForMethod(VerificationMethod.document)).toBe(IdentityAssuranceLevel.identity_verified);
  });

  it('raises monotonically — a weaker signal never downgrades', () => {
    const a0 = assertedAssurance();
    const a1 = raiseAssurance(a0, VerificationMethod.document, 100); // -> identity_verified
    expect(a1.level).toBe(IdentityAssuranceLevel.identity_verified);
    const a2 = raiseAssurance(a1, VerificationMethod.email_link, 200); // weaker, must not lower
    expect(a2.level).toBe(IdentityAssuranceLevel.identity_verified);
  });

  it('gate: account only for verified Person with no existing account', () => {
    expect(canProvisionAccount(assertedAssurance())).toBe(false); // unverified
    const verified = raiseAssurance(assertedAssurance(), VerificationMethod.phone_otp, 1);
    expect(canProvisionAccount(verified)).toBe(true);
    expect(canProvisionAccount({ ...verified, hasAccount: true })).toBe(false); // already has one
  });
});

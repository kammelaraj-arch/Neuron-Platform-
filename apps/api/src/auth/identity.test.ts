import { describe, it, expect } from 'vitest';
import { EncryptionService } from '../crypto/encryption.service';
import { normalizeEmail, usernameKey, sealedIdentityColumns, revealIdentity } from './identity';

const crypto = new EncryptionService();

describe('identity encryption', () => {
  it('normalizes email (case + whitespace)', () => {
    expect(normalizeEmail('  Raj@MSN.com ')).toBe('raj@msn.com');
  });

  it('blind index is deterministic per normalized email and opaque', () => {
    const a = usernameKey(crypto, 'Raj@MSN.com');
    const b = usernameKey(crypto, 'raj@msn.com');
    expect(a).toBe(b);
    expect(a).not.toContain('raj');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('seals identity (username=blind index, plaintext scrubbed) and reveals it back', () => {
    const cols = sealedIdentityColumns(crypto, 'u_1', 'Raj@MSN.com', 'Raj K');
    expect(cols.username).toBe(usernameKey(crypto, 'raj@msn.com'));
    expect(cols.email).toBe('');
    expect(cols.displayName).toBeNull();
    expect(cols.emailEnc).toBeTruthy();

    const revealed = revealIdentity(crypto, { id: 'u_1', email: '', displayName: null, emailEnc: cols.emailEnc, displayNameEnc: cols.displayNameEnc });
    expect(revealed.email).toBe('raj@msn.com');
    expect(revealed.displayName).toBe('Raj K');
  });

  it('falls back to plaintext columns for un-migrated legacy rows', () => {
    const revealed = revealIdentity(crypto, { id: 'u_legacy', email: 'old@example.com', displayName: 'Old Name' });
    expect(revealed.email).toBe('old@example.com');
    expect(revealed.displayName).toBe('Old Name');
  });

  it('does not decrypt with the wrong user id (AAD binds the ciphertext to the user)', () => {
    const cols = sealedIdentityColumns(crypto, 'u_1', 'a@b.com', 'A');
    // Tampering with the bound user id yields the fallback (empty), never another user's value.
    const revealed = revealIdentity(crypto, { id: 'u_2', email: '', displayName: null, emailEnc: cols.emailEnc, displayNameEnc: cols.displayNameEnc });
    expect(revealed.email).toBe('');
  });
});

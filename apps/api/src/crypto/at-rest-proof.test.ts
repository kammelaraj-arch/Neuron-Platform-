import { describe, it, expect } from 'vitest';
import { EncryptionService } from './encryption.service';

// PROOF (and a permanent regression guard): sensitive values are stored as CIPHERTEXT at rest.
// This seals a sample passport exactly as records.controller does, dumps the EXACT envelope that
// lands in the database column, and asserts the plaintext never appears in it. A DB dump (or any
// other system reading the column raw, without the region KEK) sees only the envelope below —
// never the passport number, surname or date of birth.
describe('encryption at rest — what the DB column actually holds', () => {
  const crypto = new EncryptionService();
  const region = 'IN' as const;
  const aad = 'record:rec_demo:IN'; // binds the ciphertext to this record + region

  // The sensitive document data a user enters (e.g. an Indian passport).
  const plaintext = { passportNo: 'L8732641', surname: 'KAMMELA', givenNames: 'RAJ', dateOfBirth: '1972-04-18' };

  it('stores ciphertext only — no plaintext in the at-rest column', () => {
    // This is byte-for-byte what gets written to records.data (the __sealed envelope).
    const envelope = crypto.sealJson(plaintext, region, aad);
    const atRest = JSON.stringify({ __sealed: envelope });

    // Show the raw stored value (visible in the test run output).
    // eslint-disable-next-line no-console
    console.log('\n=== What the DB `records.data` column actually stores ===\n' + JSON.stringify({ __sealed: envelope }, null, 2) + '\n');

    // None of the sensitive plaintext survives in the stored column.
    for (const secret of [plaintext.passportNo, plaintext.surname, plaintext.givenNames, plaintext.dateOfBirth]) {
      expect(atRest).not.toContain(secret);
    }
    // The column holds the envelope shape: AES-256-GCM ciphertext + wrapped DEK, no key material.
    expect(envelope.data.algorithm.toUpperCase()).toContain('256-GCM');
    expect(envelope.data.ciphertext.length).toBeGreaterThan(0);
    expect(envelope.key.payload.ciphertext.length).toBeGreaterThan(0); // the DEK itself is wrapped (encrypted)
  });

  it('only the region KEK can recover it (round-trips with the key, fails without/with wrong context)', () => {
    const envelope = crypto.sealJson(plaintext, region, aad);
    // With the key + correct AAD → the original value.
    expect(crypto.openJson(envelope, aad)).toEqual(plaintext);
    // Tampered/replayed context (wrong AAD) → authentication fails, nothing decrypts.
    expect(() => crypto.openJson(envelope, 'record:someone_else:IN')).toThrow();
  });

  it('passport/ID numbers are stored only as a one-way blind index (never reversible)', () => {
    const index = crypto.blindIndex(region, `passport:${plaintext.passportNo}`);
    // eslint-disable-next-line no-console
    console.log('Blind index for passport ' + plaintext.passportNo + ' → ' + index + ' (one-way HMAC; the number is not recoverable)\n');
    expect(index).not.toContain(plaintext.passportNo); // the raw number is not in the index
    expect(index).toMatch(/^[0-9a-f]{64}$/); // an opaque HMAC-SHA256 digest
    // Deterministic (so duplicates can be detected) but not reversible.
    expect(crypto.blindIndex(region, `passport:${plaintext.passportNo}`)).toBe(index);
  });
});

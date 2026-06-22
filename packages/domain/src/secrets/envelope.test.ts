import { describe, it, expect } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { KeyRef } from '@anvaya/contracts';
import {
  generateDataKey,
  encrypt,
  decrypt,
  wrapKey,
  unwrapKey,
  seal,
  open,
  rewrapForGrantee,
  fieldKeyPath,
} from './envelope';

const kek = (): Buffer => randomBytes(32);
const keyRef = (id: string, region: 'IN' | 'UK' | 'US' = 'IN'): KeyRef => ({
  id,
  scope: 'circle',
  region,
  version: 1,
});

describe('AES-256-GCM encrypt/decrypt', () => {
  it('round-trips plaintext', () => {
    const dek = generateDataKey();
    const ct = encrypt('family secret value', dek);
    expect(ct.algorithm).toBe('AES-256-GCM');
    expect(ct.ciphertext).not.toContain('family'); // not plaintext
    expect(decrypt(ct, dek)).toBe('family secret value');
  });

  it('uses a fresh IV each time (no deterministic ciphertext)', () => {
    const dek = generateDataKey();
    const a = encrypt('same', dek);
    const b = encrypt('same', dek);
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });

  it('fails authentication if ciphertext is tampered', () => {
    const dek = generateDataKey();
    const ct = encrypt('value', dek);
    const tampered = { ...ct, ciphertext: Buffer.from('deadbeef').toString('base64url') };
    expect(() => decrypt(tampered, dek)).toThrow();
  });

  it('fails with the wrong key', () => {
    const ct = encrypt('value', generateDataKey());
    expect(() => decrypt(ct, generateDataKey())).toThrow();
  });

  it('binds to AAD (context) — wrong AAD fails', () => {
    const dek = generateDataKey();
    const ct = encrypt('value', dek, 'record:r1|region:IN');
    expect(decrypt(ct, dek)).toBe('value');
    expect(() => decrypt({ ...ct, aad: 'record:r2|region:IN' }, dek)).toThrow();
  });

  it('rejects non-256-bit keys', () => {
    expect(() => encrypt('x', randomBytes(16))).toThrow(/AES-256/);
  });
});

describe('key wrapping (envelope)', () => {
  it('wraps and unwraps a DEK under a KEK', () => {
    const dek = generateDataKey();
    const k = kek();
    const wrapped = wrapKey(dek, k, keyRef('kek_circle_1'));
    expect(wrapped.wrappedBy.id).toBe('kek_circle_1');
    expect(unwrapKey(wrapped, k).equals(dek)).toBe(true);
  });

  it('cannot unwrap with the wrong KEK', () => {
    const wrapped = wrapKey(generateDataKey(), kek(), keyRef('k'));
    expect(() => unwrapKey(wrapped, kek())).toThrow();
  });
});

describe('seal / open (full envelope)', () => {
  it('seals a value and opens it with the KEK', () => {
    const k = kek();
    const env = seal('Asha Mehta — passport no.', k, keyRef('kek_circle_1'), 'field:passport');
    // stored envelope carries ciphertext + wrapped DEK, no plaintext anywhere
    expect(env.data.ciphertext).not.toContain('Asha');
    expect(open(env, k, 'field:passport')).toBe('Asha Mehta — passport no.');
  });

  it('open fails with wrong KEK or wrong AAD', () => {
    const k = kek();
    const env = seal('v', k, keyRef('k'), 'field:x');
    expect(() => open(env, kek(), 'field:x')).toThrow();
    expect(() => open(env, k, 'field:y')).toThrow();
  });
});

describe('fieldKeyPath (field-level encryption addressed by entity+field id)', () => {
  it('builds a stable per-field key path / AAD from the binding', () => {
    expect(fieldKeyPath({ entityId: 'e_person', fieldId: 'f_pan', recordId: 'rec_1' }, 'IN')).toBe(
      'kek://IN/field/e_person/f_pan/rec_1',
    );
    expect(fieldKeyPath({ entityId: 'e_person', fieldId: 'f_pan' }, 'IN')).toBe('kek://IN/field/e_person/f_pan');
  });

  it('binds ciphertext to its field address — a value cannot open in another field slot', () => {
    const dek = generateDataKey();
    const aadA = fieldKeyPath({ entityId: 'e_person', fieldId: 'f_pan', recordId: 'rec_1' }, 'IN');
    const aadB = fieldKeyPath({ entityId: 'e_person', fieldId: 'f_pan', recordId: 'rec_2' }, 'IN');
    const ct = encrypt('ABCPM1234K', dek, aadA);
    expect(decrypt(ct, dek)).toBe('ABCPM1234K'); // same field/record
    expect(() => decrypt({ ...ct, aad: aadB }, dek)).toThrow(); // different record → rejected
  });
});

describe('rewrapForGrantee (cross-circle sharing grant)', () => {
  it('re-wraps the DEK under the grantee KEK without touching ciphertext', () => {
    const ownerKek = kek();
    const granteeKek = kek();
    const env = seal('shared fact', ownerKek, keyRef('kek_owner'));

    const grantWrapped = rewrapForGrantee(env, ownerKek, granteeKek, keyRef('kek_grantee', 'UK'));
    expect(grantWrapped.wrappedBy.id).toBe('kek_grantee');

    // grantee can open the SAME canonical ciphertext via their wrapped DEK
    const granteeView = { data: env.data, key: grantWrapped };
    expect(open(granteeView, granteeKek)).toBe('shared fact');

    // canonical data object is unchanged (sharing never moves/copies it)
    expect(open(env, ownerKek)).toBe('shared fact');
  });
});

// The production key hierarchy: region KEK wraps an owner (circle/person) key, which wraps the
// per-record DEK. A read must unwrap the whole chain. This proves the chain round-trips and that
// a person key is independent of the circle key (one can't open the other's data).
describe('key hierarchy (region → owner → record DEK)', () => {
  it('seals under an owner key wrapped by the region KEK and opens via the chain', () => {
    const regionKek = kek();
    // Owner (circle) key, stored wrapped under the region KEK.
    const circleKey = generateDataKey();
    const wrappedCircle = wrapKey(circleKey, regionKek, keyRef('circle:c_1'));
    // Seal a record under the (unwrapped) circle key.
    const env = seal(JSON.stringify({ pan: 'AAAAA9999A' }), circleKey, keyRef('circle:c_1'), 'record:r1:IN');
    // Read: unwrap circle key with region KEK, then open the record.
    const ck = unwrapKey(wrappedCircle, regionKek);
    expect(JSON.parse(open(env, ck, 'record:r1:IN'))).toEqual({ pan: 'AAAAA9999A' });
  });

  it('a person key cannot open a record sealed under the circle key', () => {
    const circleKey = generateDataKey();
    const personKey = generateDataKey();
    const env = seal('secret', circleKey, keyRef('circle:c_1'), 'record:r2:IN');
    expect(() => open(env, personKey, 'record:r2:IN')).toThrow();
  });
});

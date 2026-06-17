import { describe, it, expect } from 'vitest';
import type { Classification, Provenance } from '@anvaya/contracts';
import {
  type AttributeVersion,
  isCurrent,
  currentVersion,
  historicVersions,
  applyChange,
} from './versioned-attribute';

const personalCurrent: Classification = {
  securityLevel: 'personal',
  scope: 'family',
  category: 'primary',
  retention: 'lifetime',
  temporal: 'current',
};

const prov = (setAt: number, doc?: string): Provenance => ({
  setBy: 'actor_1',
  setAt,
  verificationState: 'verified',
  assuranceLevel: 0.9,
  ...(doc ? { sourceDocumentId: doc } : {}),
});

const PRE = 1_500_000_000_000;
const WEDDING = 1_600_000_000_000;

describe('versioned-attribute (name change on marriage)', () => {
  const initial: AttributeVersion<string>[] = [
    { value: 'Asha Rao', classification: personalCurrent, provenance: prov(PRE) },
  ];

  it('starts with one current version', () => {
    expect(currentVersion(initial)?.value).toBe('Asha Rao');
    expect(historicVersions(initial)).toHaveLength(0);
  });

  it('applyChange retires the old name and sets the new current; input untouched', () => {
    const after = applyChange(initial, {
      value: 'Asha Mehta',
      provenance: prov(WEDDING, 'doc_marriage_cert'),
    });

    // exactly one current, exactly one historic
    expect(after.filter(isCurrent)).toHaveLength(1);
    expect(currentVersion(after)?.value).toBe('Asha Mehta');
    const historic = historicVersions(after);
    expect(historic).toHaveLength(1);
    expect(historic[0]?.value).toBe('Asha Rao'); // maiden name preserved
    expect(historic[0]?.classification.temporal).toBe('historic');

    // new version inherited prior classification (level/scope/retention) + carries cert provenance
    expect(currentVersion(after)?.classification.securityLevel).toBe('personal');
    expect(currentVersion(after)?.provenance.sourceDocumentId).toBe('doc_marriage_cert');

    // purity: original untouched
    expect(initial[0]?.classification.temporal).toBe('current');
    expect(initial).toHaveLength(1);
  });

  it('successive changes keep exactly one current (e.g. divorce → revert)', () => {
    const married = applyChange(initial, { value: 'Asha Mehta', provenance: prov(WEDDING) });
    const reverted = applyChange(married, { value: 'Asha Rao', provenance: prov(WEDDING + 1) });
    expect(reverted.filter(isCurrent)).toHaveLength(1);
    expect(currentVersion(reverted)?.value).toBe('Asha Rao');
    expect(historicVersions(reverted)).toHaveLength(2);
  });

  it('throws if there is no classification to inherit and none provided', () => {
    expect(() => applyChange<string>([], { value: 'X', provenance: prov(PRE) })).toThrow();
  });

  it('accepts an explicit classification when starting fresh', () => {
    const created = applyChange<string>([], {
      value: 'New',
      provenance: prov(PRE),
      classification: personalCurrent,
    });
    expect(currentVersion(created)?.value).toBe('New');
  });
});

import { describe, it, expect } from 'vitest';
import { toContactPoints, dedupePoints, mergePointLists, projectEmails, projectPhones } from './contact-points';

describe('contact points (multi-valued, labelled)', () => {
  it('coerces strings and objects into labelled points, dropping empties', () => {
    const r = toContactPoints(['a@x.com', { label: 'work', value: 'b@x.com', primary: true }, '  ', { value: '' }], 'personal');
    expect(r).toEqual([
      { label: 'personal', value: 'a@x.com' },
      { label: 'work', value: 'b@x.com', primary: true },
    ]);
  });

  it('dedupes by value (case-insensitive) and forces exactly one primary', () => {
    const r = dedupePoints([
      { label: 'home', value: 'A@x.com' },
      { label: 'work', value: 'a@x.com', primary: true }, // dup value → dropped
      { label: 'other', value: 'c@x.com' },
    ]);
    expect(r.map((p) => p.value)).toEqual(['A@x.com', 'c@x.com']);
    expect(r.filter((p) => p.primary).length).toBe(1);
    expect(r[0]!.primary).toBe(true); // first entry becomes primary when none survived as primary
  });

  it('keeps a single primary when one is explicitly marked', () => {
    const r = dedupePoints([{ label: 'home', value: '1' }, { label: 'work', value: '2', primary: true }]);
    expect(r[1]!.primary).toBe(true);
    expect(r[0]!.primary).toBeUndefined();
  });

  it('merges two lists, keep first, de-duped', () => {
    const r = mergePointLists([{ label: 'mobile', value: '+44 1' }], [{ label: 'work', value: '+44 1' }, { label: 'home', value: '+44 2' }]);
    expect(r.map((p) => p.value)).toEqual(['+44 1', '+44 2']);
  });

  it('projects normalised emails/phones for the dedup index', () => {
    expect(projectEmails([{ label: 'x', value: 'A@X.com' }, { label: 'y', value: 'bad' }])).toEqual(['a@x.com']);
    expect(projectPhones([{ label: 'x', value: '+44 7700 900123' }, { label: 'y', value: '—' }])).toEqual(['+447700900123']);
  });
});

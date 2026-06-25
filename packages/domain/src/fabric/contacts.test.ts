import { describe, it, expect } from 'vitest';
import { contactNameKey, unionContactPoints, pickGoldenKind, groupDuplicates } from './contacts';

describe('contact golden-record helpers', () => {
  it('name key normalises case/space for grouping', () => {
    expect(contactNameKey('  Raj   Kammela ')).toBe('raj kammela');
    expect(contactNameKey(null)).toBe('');
  });

  it('unions contact points, de-duped, keep first', () => {
    const r = unionContactPoints(
      { emails: ['a@x.com'], phones: ['+44 1'] },
      { emails: ['a@x.com', 'b@y.com'], phones: ['+44 2', ' '] },
    );
    expect(r.emails).toEqual(['a@x.com', 'b@y.com']);
    expect(r.phones).toEqual(['+44 1', '+44 2']);
  });

  it('keeps the member identity when merging', () => {
    expect(pickGoldenKind('external', 'member')).toBe('member');
    expect(pickGoldenKind('member', 'external')).toBe('member');
    expect(pickGoldenKind('external', 'external')).toBe('external');
  });

  it('groups only real duplicates (same name, 2+), ignores blanks', () => {
    const people = [
      { id: '1', displayName: 'Raj Kammela' },
      { id: '2', displayName: 'raj  kammela' },
      { id: '3', displayName: 'Alone Person' },
      { id: '4', displayName: '' },
    ];
    const groups = groupDuplicates(people);
    expect(groups.length).toBe(1);
    expect(groups[0]!.map((p) => p.id).sort()).toEqual(['1', '2']);
  });
});

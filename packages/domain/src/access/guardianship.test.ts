import { describe, it, expect } from 'vitest';
import type { AccessGrant, CatalogRelationship } from '@anvaya/contracts';
import {
  ageInYears,
  isMinor,
  isGuardianOf,
  isGrantActive,
  resolveEffectiveAccess,
} from './guardianship';

const T = Date.UTC(2026, 0, 1); // fixed "now"
const YEARS = (n: number) => n * 365.2425 * 24 * 60 * 60 * 1000;
const dobAgo = (years: number) => T - YEARS(years);

const rel = (
  id: string,
  from: string,
  to: string,
  type: string,
  extra: Partial<CatalogRelationship> = {},
): CatalogRelationship => ({
  id,
  fromEntityId: from,
  toEntityId: to,
  relationshipType: type,
  cardinality: 'one_to_many',
  isActive: true,
  status: 'active',
  createdAt: T,
  updatedAt: T,
  ...extra,
});

const grant = (over: Partial<AccessGrant> = {}): AccessGrant => ({
  id: 'g1',
  subjectPersonId: 'p_dad',
  granteePersonId: 'p_asha',
  kind: 'consent_delegation',
  scope: ['email'],
  permissions: ['view'],
  grantStatus: 'active',
  status: 'active',
  grantedAt: T,
  grantedByPersonId: 'p_dad',
  validFrom: T - YEARS(1),
  isActive: true,
  createdAt: T,
  updatedAt: T,
  ...over,
});

describe('age + minority', () => {
  it('computes whole years', () => {
    expect(ageInYears(dobAgo(15), T)).toBe(15);
    expect(ageInYears(dobAgo(40.7), T)).toBe(40);
  });
  it('uses the configurable jurisdiction age of majority', () => {
    expect(isMinor(dobAgo(15), T, 'IN')).toBe(true);
    expect(isMinor(dobAgo(18), T, 'IN')).toBe(false);
    expect(isMinor(dobAgo(17.9), T, 'UK')).toBe(true);
  });
  it('treats unknown DOB as adult (never over-grants)', () => {
    expect(isMinor(undefined, T, 'IN')).toBe(false);
  });
});

describe('guardian edges', () => {
  const rels = [rel('r1', 'p_asha', 'p_meera', 'parent_of')];
  it('detects a parent_of edge either direction', () => {
    expect(isGuardianOf(rels, 'p_asha', 'p_meera', T)).toBe(true);
    expect(isGuardianOf([rel('r2', 'p_meera', 'p_asha', 'child_of')], 'p_asha', 'p_meera', T)).toBe(true);
    expect(isGuardianOf(rels, 'p_ravi', 'p_meera', T)).toBe(false);
  });
  it('ignores edges closed before asOf', () => {
    const closed = [rel('r3', 'p_asha', 'p_meera', 'guardian_of', { validTo: T - YEARS(1) })];
    expect(isGuardianOf(closed, 'p_asha', 'p_meera', T)).toBe(false);
  });
});

describe('grant validity', () => {
  it('honours status and the validity window', () => {
    expect(isGrantActive(grant(), T)).toBe(true);
    expect(isGrantActive(grant({ grantStatus: 'revoked' }), T)).toBe(false);
    expect(isGrantActive(grant({ validTo: T - 1 }), T)).toBe(false);
    expect(isGrantActive(grant({ validFrom: T + YEARS(1) }), T)).toBe(false);
  });
});

describe('resolveEffectiveAccess', () => {
  const subjectMinor = { personId: 'p_meera', dateOfBirthMs: dobAgo(15), jurisdiction: 'IN' as const };
  const subjectAdult = { personId: 'p_dad', dateOfBirthMs: dobAgo(70), jurisdiction: 'IN' as const };
  const rels = [rel('r1', 'p_asha', 'p_meera', 'parent_of')];

  it('grants self full access', () => {
    const acc = resolveEffectiveAccess({
      granteePersonId: 'p_meera',
      subject: subjectMinor,
      relationships: [],
      grants: [],
      asOf: T,
    });
    expect(acc?.kind).toBe('self');
    expect(acc?.full).toBe(true);
  });

  it('gives a guardian FULL access to a minor, not revocable', () => {
    const acc = resolveEffectiveAccess({
      granteePersonId: 'p_asha',
      subject: subjectMinor,
      relationships: rels,
      grants: [],
      asOf: T,
    });
    expect(acc?.kind).toBe('guardian_minor');
    expect(acc?.full).toBe(true);
    expect(acc?.revocableByOwner).toBe(false);
    expect(acc?.scope).toEqual(['*']);
  });

  it('steps down to no/consent access once the child reaches majority', () => {
    const grownUp = { ...subjectMinor, dateOfBirthMs: dobAgo(19) };
    const acc = resolveEffectiveAccess({
      granteePersonId: 'p_asha',
      subject: grownUp,
      relationships: rels,
      grants: [],
      asOf: T,
    });
    expect(acc).toBeUndefined(); // guardian rule no longer applies; no consent on file
  });

  it('resolves a scoped, revocable consent delegation between adults', () => {
    const acc = resolveEffectiveAccess({
      granteePersonId: 'p_asha',
      subject: subjectAdult,
      relationships: [],
      grants: [grant({ subjectPersonId: 'p_dad', scope: ['email', 'documents'], permissions: ['view'] })],
      asOf: T,
    });
    expect(acc?.kind).toBe('consent_delegation');
    expect(acc?.full).toBe(false);
    expect(acc?.revocableByOwner).toBe(true);
    expect(acc?.scope.sort()).toEqual(['documents', 'email']);
  });

  it('returns undefined when there is no relationship or grant', () => {
    expect(
      resolveEffectiveAccess({
        granteePersonId: 'p_stranger',
        subject: subjectAdult,
        relationships: [],
        grants: [],
        asOf: T,
      }),
    ).toBeUndefined();
  });
});

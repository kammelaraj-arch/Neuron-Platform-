import { describe, it, expect } from 'vitest';
import { resolveCrud, canDo, type PermissionContext } from './permissions';

const base: PermissionContext = {
  isSelf: false, isOwner: false, callerIsGuardian: false,
  targetHasAccount: false, targetIsMinor: false, targetAgeYears: 40, sensitive: false,
};

describe('resolveCrud — field/category permissions', () => {
  it('self adult has full control of their own data', () => {
    expect(resolveCrud({ ...base, isSelf: true })).toEqual({ view: true, create: true, edit: true, delete: true });
  });

  it('self minor under 12 has no access (guardian-managed)', () => {
    expect(resolveCrud({ ...base, isSelf: true, targetIsMinor: true, targetAgeYears: 9 })).toEqual({ view: false, create: false, edit: false, delete: false });
  });

  it('self minor 12–17 is read-only on the profile', () => {
    expect(resolveCrud({ ...base, isSelf: true, targetIsMinor: true, targetAgeYears: 14 })).toEqual({ view: true, create: false, edit: false, delete: false });
  });

  it('self minor 12–17 may add/maintain school (education) info', () => {
    const g = resolveCrud({ ...base, isSelf: true, targetIsMinor: true, targetAgeYears: 14, category: 'education' });
    expect(g.view).toBe(true);
    expect(g.create).toBe(true);
    expect(g.edit).toBe(true);
    expect(g.delete).toBe(false);
  });

  it('guardian of a minor has full control of the minor data', () => {
    expect(resolveCrud({ ...base, callerIsGuardian: true, targetIsMinor: true, targetAgeYears: 10 })).toEqual({ view: true, create: true, edit: true, delete: true });
  });

  it('owner of a MANAGED member has full control', () => {
    expect(resolveCrud({ ...base, isOwner: true, targetHasAccount: false })).toEqual({ view: true, create: true, edit: true, delete: true });
  });

  it('owner of a SELF-MANAGED adult is view-only (non-sensitive) and blocked on sensitive', () => {
    expect(resolveCrud({ ...base, isOwner: true, targetHasAccount: true, sensitive: false })).toEqual({ view: true, create: false, edit: false, delete: false });
    expect(resolveCrud({ ...base, isOwner: true, targetHasAccount: true, sensitive: true })).toEqual({ view: false, create: false, edit: false, delete: false });
  });

  it('other family member sees a managed member (view only) but not a self-managed adult’s sensitive data', () => {
    expect(resolveCrud({ ...base, targetHasAccount: false })).toEqual({ view: true, create: false, edit: false, delete: false });
    expect(resolveCrud({ ...base, targetHasAccount: true, sensitive: true })).toEqual({ view: false, create: false, edit: false, delete: false });
  });

  it('canDo mirrors resolveCrud', () => {
    expect(canDo('edit', { ...base, isSelf: true })).toBe(true);
    expect(canDo('delete', { ...base, isOwner: true, targetHasAccount: true })).toBe(false);
  });
});

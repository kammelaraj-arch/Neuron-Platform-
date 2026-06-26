import { describe, it, expect } from 'vitest';
import { MinorAction, defaultMinorPolicy, minorCan, reachedSelfManagement } from './minor-capability';

describe('minor capability policy', () => {
  it('default allows low-risk self-service, blocks the rest', () => {
    const p = defaultMinorPolicy();
    expect(minorCan(p, MinorAction.add_school_record)).toBe(true);
    expect(minorCan(p, MinorAction.view_own)).toBe(true);
    expect(minorCan(p, 'delete_record' as MinorAction)).toBe(false);
  });

  it('self-management reached at the policy age', () => {
    const p = defaultMinorPolicy();
    expect(reachedSelfManagement(p, 17)).toBe(false);
    expect(reachedSelfManagement(p, 18)).toBe(true);
  });

  it('policy is configurable (not hardcoded)', () => {
    const strict = { allow: [MinorAction.view_own], selfManageFromAge: 21 };
    expect(minorCan(strict, MinorAction.add_school_record)).toBe(false);
    expect(reachedSelfManagement(strict, 18)).toBe(false);
  });
});

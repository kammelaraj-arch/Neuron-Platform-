import { describe, it, expect } from 'vitest';
import { MatchSignal, ResolutionDecision, scoreCandidate, resolveIdentity } from './resolution';

describe('identity resolution scoring (Principle 0 gate)', () => {
  it('Tier 1: a verified strong identifier forces link_existing', () => {
    const r = scoreCandidate({ candidateId: 'p1', signals: [MatchSignal.email_verified] });
    expect(r.deterministic).toBe(true);
    expect(r.decision).toBe(ResolutionDecision.link_existing);
    expect(scoreCandidate({ candidateId: 'p2', signals: [MatchSignal.gov_id] }).decision).toBe(ResolutionDecision.link_existing);
  });

  it('Tier 2 high (composite + dob) → auto_merge', () => {
    const r = scoreCandidate({ candidateId: 'p1', signals: [MatchSignal.composite, MatchSignal.dob] });
    expect(r.score).toBeGreaterThanOrEqual(10);
    expect(r.decision).toBe(ResolutionDecision.auto_merge);
  });

  it('Tier 2 medium (phonetic name + dob) → confirm', () => {
    const r = scoreCandidate({ candidateId: 'p1', signals: [MatchSignal.name_phonetic, MatchSignal.dob] });
    expect(r.decision).toBe(ResolutionDecision.confirm);
  });

  it('weak (country only) → create_new', () => {
    expect(scoreCandidate({ candidateId: 'p1', signals: [MatchSignal.country_of_birth] }).decision).toBe(ResolutionDecision.create_new);
  });

  it('resolveIdentity picks the strongest decision across candidates', () => {
    const res = resolveIdentity([
      { candidateId: 'weak', signals: [MatchSignal.name_phonetic] },
      { candidateId: 'strong', signals: [MatchSignal.phone_verified] },
    ]);
    expect(res.decision).toBe(ResolutionDecision.link_existing);
    expect(res.matched?.candidateId).toBe('strong');
  });

  it('no candidates → create_new', () => {
    expect(resolveIdentity([]).decision).toBe(ResolutionDecision.create_new);
  });
});

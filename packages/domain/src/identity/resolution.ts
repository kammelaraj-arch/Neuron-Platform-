// Identity Resolution scoring — the tiered, weighted decision that enforces Principle 0
// (one real human = one canonical Person) BEFORE any Add* command persists a Person.
//
// Tier 1 (deterministic): a verified email / phone / government-ID blind-index match is
// near-certain → the same human; block the duplicate, route to link/claim.
// Tier 2 (probabilistic): candidates share ≥1 soft blind index (phonetic name, DOB, country,
// composite). Score with weighted evidence (Fellegi–Sunter-style); high → auto-merge, medium
// → ask the user "same person?", low → create new. Pure — matching is done on blind indexes
// upstream; this only decides. Tested.

/** The blind-index signals that can match between a new record and an existing candidate. */
export const MatchSignal = {
  email_verified: 'email_verified',
  phone_verified: 'phone_verified',
  gov_id: 'gov_id',
  name_exact: 'name_exact',
  name_phonetic: 'name_phonetic',
  dob: 'dob',
  country_of_birth: 'country_of_birth',
  composite: 'composite', // HMAC(normSurname + dob + country)
} as const;
export type MatchSignal = (typeof MatchSignal)[keyof typeof MatchSignal];

/** Verified strong identifiers — any one is a near-certain match (Tier 1). */
export const DETERMINISTIC_SIGNALS: readonly MatchSignal[] = [
  MatchSignal.email_verified,
  MatchSignal.phone_verified,
  MatchSignal.gov_id,
];

/** Soft-evidence weights (log-likelihood-style points) for Tier-2 scoring. */
export const SIGNAL_WEIGHTS: Readonly<Record<MatchSignal, number>> = {
  [MatchSignal.email_verified]: 0, // handled deterministically, not scored
  [MatchSignal.phone_verified]: 0,
  [MatchSignal.gov_id]: 0,
  [MatchSignal.name_exact]: 6,
  [MatchSignal.name_phonetic]: 3,
  [MatchSignal.dob]: 5,
  [MatchSignal.country_of_birth]: 1,
  [MatchSignal.composite]: 7,
};

export const SCORE_HIGH = 10; // ≥ → treat as duplicate (auto-suggest merge)
export const SCORE_MEDIUM = 6; // ≥ → surface "possible match — same person?"

export const ResolutionDecision = {
  link_existing: 'link_existing', // Tier 1: same human — block create, link/claim
  auto_merge: 'auto_merge', // Tier 2 high — duplicate, suggest reversible merge
  confirm: 'confirm', // Tier 2 medium — ask the user
  create_new: 'create_new', // low — a new Person
} as const;
export type ResolutionDecision = (typeof ResolutionDecision)[keyof typeof ResolutionDecision];

export interface CandidateMatch {
  candidateId: string;
  signals: readonly MatchSignal[];
}

export interface CandidateScore {
  candidateId: string;
  deterministic: boolean;
  score: number;
  decision: ResolutionDecision;
}

/** Score a single candidate's matched signals into a tier/decision. */
export function scoreCandidate(match: CandidateMatch): CandidateScore {
  const signals = new Set(match.signals);
  const deterministic = DETERMINISTIC_SIGNALS.some((s) => signals.has(s));
  let score = 0;
  for (const s of signals) score += SIGNAL_WEIGHTS[s] ?? 0;
  let decision: ResolutionDecision;
  if (deterministic) decision = ResolutionDecision.link_existing;
  else if (score >= SCORE_HIGH) decision = ResolutionDecision.auto_merge;
  else if (score >= SCORE_MEDIUM) decision = ResolutionDecision.confirm;
  else decision = ResolutionDecision.create_new;
  return { candidateId: match.candidateId, deterministic, score, decision };
}

const DECISION_SEVERITY: Record<ResolutionDecision, number> = {
  [ResolutionDecision.create_new]: 0,
  [ResolutionDecision.confirm]: 1,
  [ResolutionDecision.auto_merge]: 2,
  [ResolutionDecision.link_existing]: 3,
};

export interface Resolution {
  decision: ResolutionDecision;
  /** Best (strongest) candidate, when the decision is not create_new. */
  matched?: CandidateScore;
  /** All candidates that scored at least "confirm", strongest first — for review UIs. */
  candidates: CandidateScore[];
}

/**
 * Resolve a prospective new Person against existing candidates. Returns the strongest
 * decision: a deterministic match forces link_existing; otherwise the highest-scoring
 * candidate drives auto_merge / confirm / create_new.
 */
export function resolveIdentity(candidates: readonly CandidateMatch[]): Resolution {
  const scored = candidates
    .map(scoreCandidate)
    .sort(
      (a, b) =>
        DECISION_SEVERITY[b.decision] - DECISION_SEVERITY[a.decision] || b.score - a.score,
    );
  const top = scored[0];
  if (!top || top.decision === ResolutionDecision.create_new) {
    return { decision: ResolutionDecision.create_new, candidates: [] };
  }
  return {
    decision: top.decision,
    matched: top,
    candidates: scored.filter((c) => c.decision !== ResolutionDecision.create_new),
  };
}

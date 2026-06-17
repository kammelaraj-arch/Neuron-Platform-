// FIXTURES ONLY — never import this in production code.
// This file is banned from production entrypoints via ESLint no-restricted-imports.

import type { Classification } from '../src/types/classification';

export const fixtureClassificationPublic: Classification = {
  securityLevel: 'public',
  scope: 'family',
  category: 'primary',
  retention: 'long',
  temporal: 'current',
};

export const fixtureClassificationPersonal: Classification = {
  securityLevel: 'personal',
  scope: 'personal',
  category: 'primary',
  retention: 'lifetime',
  temporal: 'current',
};

export const fixtureClassificationConfidential: Classification = {
  securityLevel: 'confidential',
  scope: 'personal',
  category: 'secondary',
  retention: 'long',
  temporal: 'current',
};

export const fixtureClassificationSecret: Classification = {
  securityLevel: 'secret',
  scope: 'personal',
  category: 'primary',
  retention: 'lifetime',
  temporal: 'current',
};

export const fixtureClassificationSensitive: Classification = {
  securityLevel: 'sensitive',
  scope: 'personal',
  category: 'primary',
  retention: 'lifetime',
  temporal: 'historic',
};

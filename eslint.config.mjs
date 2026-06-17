import tseslint from '@typescript-eslint/eslint-plugin';
import tsparser from '@typescript-eslint/parser';

/** @type {import('eslint').Linter.Config[]} */
export default [
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/*.d.ts',
    ],
  },
  {
    files: ['packages/*/src/**/*.ts', 'packages/*/src/**/*.tsx'],
    languageOptions: {
      parser: tsparser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
    },
    plugins: {
      '@typescript-eslint': tseslint,
    },
    rules: {
      ...tseslint.configs['recommended'].rules,
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
    },
  },
  // Ban fixture imports from production code (non-test, non-fixture, non-stories files)
  {
    files: [
      'packages/*/src/**/*.ts',
      'packages/*/src/**/*.tsx',
    ],
    ignores: [
      '**/*.test.ts',
      '**/*.test.tsx',
      '**/*.spec.ts',
      '**/*.spec.tsx',
      '**/*.fixture.ts',
      '**/*.fixture.tsx',
      '**/*.stories.ts',
      '**/*.stories.tsx',
      '**/fixtures/**',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@anvaya/*/fixtures', '@anvaya/contracts/fixtures'],
              message:
                'Fixtures are quarantined. Only import from *.test.ts, *.fixture.ts, *.stories.tsx, or the fixtures/ directory itself.',
            },
          ],
        },
      ],
    },
  },
];

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const fromHere = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./test/setup.ts'],
    // Guarantee a single React instance across alias-resolved workspace source.
    deps: { optimizer: { web: { include: ['react', 'react-dom'] } } },
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    // Resolve workspace packages from source — no build step needed for tests.
    alias: [
      { find: '@anvaya/contracts/fixtures', replacement: fromHere('../contracts/fixtures/index.ts') },
      { find: '@anvaya/contracts', replacement: fromHere('../contracts/src/index.ts') },
      { find: '@anvaya/design-tokens', replacement: fromHere('../design-tokens/src/index.ts') },
      { find: '@anvaya/ui-core', replacement: fromHere('../ui-core/src/index.ts') },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      exclude: [
        'src/**/*.test.ts',
        'src/**/*.test.tsx',
        'src/**/*.stories.tsx',
        'src/index.ts',
      ],
    },
  },
});

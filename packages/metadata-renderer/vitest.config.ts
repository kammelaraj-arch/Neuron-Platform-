import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const fromHere = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./test/setup.ts'],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    deps: { optimizer: { web: { include: ['react', 'react-dom'] } } },
    // Resolve workspace packages from source — no build step needed for tests.
    alias: [
      { find: '@anvaya/contracts/fixtures', replacement: fromHere('../contracts/fixtures/index.ts') },
      { find: '@anvaya/contracts', replacement: fromHere('../contracts/src/index.ts') },
      { find: '@anvaya/design-tokens', replacement: fromHere('../design-tokens/src/index.ts') },
      { find: '@anvaya/ui-core', replacement: fromHere('../ui-core/src/index.ts') },
      { find: '@anvaya/ui-web', replacement: fromHere('../ui-web/src/index.ts') },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      exclude: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'src/index.ts'],
    },
  },
});

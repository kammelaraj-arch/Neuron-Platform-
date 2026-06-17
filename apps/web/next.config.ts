import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  // Workspace UI packages ship dual ESM/CJS; let Next transpile them so the
  // App Router (client + server) bundles them cleanly.
  transpilePackages: [
    '@anvaya/contracts',
    '@anvaya/design-tokens',
    '@anvaya/ui-core',
    '@anvaya/ui-web',
  ],
};

export default nextConfig;

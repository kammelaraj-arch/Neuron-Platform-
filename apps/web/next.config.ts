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
    '@anvaya/metadata-renderer',
    '@anvaya/domain',
  ],
  // The catalogue + control library now live inside the Admin console.
  async redirects() {
    return [
      { source: '/library', destination: '/admin/library', permanent: false },
      { source: '/catalogue', destination: '/admin/catalogue', permanent: false },
    ];
  },
  // Defence-in-depth HTTP security headers (clickjacking, MIME sniffing, referrer, HSTS) + a CSP
  // compatible with the app (inline styles; API fetch; data/blob images for previews & scans).
  async headers() {
    const api = process.env['NEXT_PUBLIC_API_URL'] || 'https://api.anvaya.one';
    // Google Maps JS (optional map/Street-View address picker) loads its script + workers + tiles +
    // fonts from these Google origins; without them the CSP blocks the map entirely. Tiles are images
    // (covered by img-src https:). Everything else stays locked to 'self' + our API.
    const gmapsScript = 'https://maps.googleapis.com https://maps.gstatic.com';
    const csp = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline' ${gmapsScript}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      `connect-src 'self' ${api} ${gmapsScript}`,
      "worker-src 'self' blob:",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ');
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'geolocation=(), microphone=(), camera=(self), payment=()' },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
      ],
    }];
  },
};

export default nextConfig;

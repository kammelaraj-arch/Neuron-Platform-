// Security hardening middleware — no external dependency.
//   • securityHeaders: defence-in-depth HTTP headers (clickjacking, MIME sniffing, referrer
//     leakage, HSTS, a conservative API CSP, cross-origin isolation).
//   • rateLimit: a per-IP sliding-window limiter for brute-force-sensitive routes (login, signup,
//     PIN verify, OCR), so credential-stuffing / PIN-guessing is throttled. In-memory per process;
//     behind the gateway each cell also limits, and a real deployment can add a WAF/edge limiter.

import type { Request, Response, NextFunction } from 'express';

export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=(self), payment=()');
  // The API returns JSON + (inline) file bytes; lock the document context down hard.
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  // HSTS only makes sense over TLS (the edge terminates HTTPS); harmless to always send.
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
}

const clientIp = (req: Request): string =>
  (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim()
  || req.socket?.remoteAddress || 'unknown';

interface Bucket { count: number; reset: number }

/** Per-IP sliding-window rate limiter for the given path prefixes. */
export function rateLimit(opts: { windowMs: number; max: number; prefixes: string[] }) {
  const buckets = new Map<string, Bucket>();
  return function limiter(req: Request, res: Response, next: NextFunction): void {
    const path = req.path || req.url || '';
    if (!opts.prefixes.some((p) => path === p || path.startsWith(p))) { next(); return; }
    const now = Date.now();
    const key = `${clientIp(req)}|${opts.prefixes.find((p) => path.startsWith(p)) ?? path}`;
    const b = buckets.get(key);
    if (!b || b.reset < now) {
      buckets.set(key, { count: 1, reset: now + opts.windowMs });
    } else if (b.count >= opts.max) {
      const retry = Math.ceil((b.reset - now) / 1000);
      res.setHeader('Retry-After', String(retry));
      res.status(429).json({ message: `Too many requests — try again in ${retry}s.` });
      return;
    } else {
      b.count += 1;
    }
    // Opportunistic cleanup so the map can't grow unbounded.
    if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
    next();
  };
}

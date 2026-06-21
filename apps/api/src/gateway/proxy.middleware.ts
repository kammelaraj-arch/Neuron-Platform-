// Gateway reverse-proxy — the "Anvaya One Fabric" front. The data plane (records, persons,
// circles, profile) is piped to the per-country fabric service for the caller's region, so
// each country's record traffic is handled by its own service. Auth/onboarding (which can
// touch the Common DB and, for signup/changeRegion, more than one cell) stays on the gateway.
// Uses Node's built-in http (no extra dependency): all methods + streaming (incl. file
// downloads) and cookies pass through unchanged; cookie-parser only reads headers, so the
// request body stream is intact for piping.

import http from 'node:http';
import type { Request, Response, NextFunction } from 'express';
import type { RegionCode } from '@anvaya/contracts';
import type { AppConfig } from '../config';
import { verifySession, parseSessionPayload } from '../auth/session';

const COOKIE = 'anv_session';

// Data-plane route prefixes proxied to the country fabric (by the caller's region). Everything
// else (/, /auth/*, /health) is served locally by the gateway.
const PROXY_PREFIXES = ['/records', '/persons', '/circles', '/me', '/address', '/connect'];
const isProxied = (path: string) =>
  PROXY_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));

export function makeGatewayProxy(cfg: AppConfig) {
  return function gatewayProxy(req: Request, res: Response, next: NextFunction): void {
    if (!isProxied(req.path)) { next(); return; }

    const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
    const parts = parseSessionPayload(verifySession(cookies?.[COOKIE], cfg.sessionSecret));
    if (!parts) { res.status(401).json({ message: 'Not authenticated' }); return; }
    const region = parts.region as RegionCode;
    const url = new URL(cfg.fabricUrls[region]);

    const upstream = http.request(
      {
        protocol: url.protocol, hostname: url.hostname, port: url.port || 80,
        method: req.method, path: req.originalUrl,
        headers: { ...req.headers, host: url.host },
      },
      (up) => { res.writeHead(up.statusCode ?? 502, up.headers); up.pipe(res); },
    );
    upstream.on('error', (err) => {
      if (!res.headersSent) res.status(502).json({ message: `Fabric ${region} unavailable`, detail: err.message });
    });
    req.pipe(upstream);
  };
}

// Defence in depth on a country fabric: reject a request whose session region isn't this
// service's region (should never happen — the gateway routes correctly — but guarantees a
// UK service can never act on an IN session even if misrouted).
export function makeCellGuard(cfg: AppConfig) {
  return function cellGuard(req: Request, res: Response, next: NextFunction): void {
    const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
    const parts = parseSessionPayload(verifySession(cookies?.[COOKIE], cfg.sessionSecret));
    if (parts && cfg.fabricRegion && parts.region !== cfg.fabricRegion) {
      res.status(409).json({ message: `Wrong fabric cell: ${parts.region} request reached ${cfg.fabricRegion} service` });
      return;
    }
    next();
  };
}

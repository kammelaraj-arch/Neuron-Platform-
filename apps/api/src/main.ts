import './observability/telemetry'; // MUST be first — instruments http/express before load
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { loadConfig } from './config';
import { EncryptionService } from './crypto/encryption.service';
import { makeGatewayProxy, makeCellGuard } from './gateway/proxy.middleware';
import { requestId } from './observability/request-id.middleware';
import { securityHeaders, rateLimit } from './security/security.middleware';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Don't advertise the framework; cap body size; harden headers.
  app.getHttpAdapter().getInstance().disable?.('x-powered-by');
  app.useBodyParser('json', { limit: '12mb' });
  app.useBodyParser('urlencoded', { limit: '12mb', extended: true });
  app.use(securityHeaders);
  app.use(requestId);
  app.use(cookieParser());
  // CORS locked to the app origin(s) (credentials are cookies) — not a wildcard reflector.
  const allowed = (process.env.APP_BASE ?? 'https://anvaya.one').split(',').map((s) => s.trim());
  app.enableCors({
    origin: (origin: string | undefined, cb: (err: Error | null, ok?: boolean) => void) =>
      cb(null, !origin || allowed.includes(origin) || /^https?:\/\/localhost(:\d+)?$/.test(origin)),
    credentials: true,
  });
  // Throttle brute-force-sensitive routes (login / signup / PIN verify / OCR).
  app.use(rateLimit({ windowMs: 60_000, max: 20, prefixes: ['/auth/login', '/auth/signup', '/admin/security/pin/verify', '/records/extract'] }));
  const cfg = loadConfig();
  // Load region master keys from the KEK custody provider (our Vault) into the in-memory cache so
  // the crypto hot path stays synchronous. No-op + env fallback when Vault isn't configured.
  await app.get(EncryptionService).loadKeys(cfg.regions.map((r) => r.region));
  // In gateway role, pipe the data plane to the per-country fabric services (cookie-parser
  // first so the proxy can read the session region; body stream stays intact for piping).
  if (cfg.fabricRole === 'gateway') app.use(makeGatewayProxy(cfg));
  if (cfg.fabricRole === 'cell') app.use(makeCellGuard(cfg));
  await app.listen(cfg.port);
  // eslint-disable-next-line no-console
  console.log(`anvaya-fabric [${cfg.fabricRole}${cfg.fabricRegion ? `:${cfg.fabricRegion}` : ''}] listening on :${cfg.port} · regions=${cfg.regions.map((r) => r.region).join(',') || 'none'}`);
}
void bootstrap();

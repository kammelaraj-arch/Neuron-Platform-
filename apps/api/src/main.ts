import './observability/telemetry'; // MUST be first — instruments http/express before load
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { loadConfig } from './config';
import { makeGatewayProxy, makeCellGuard } from './gateway/proxy.middleware';
import { requestId } from './observability/request-id.middleware';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(requestId);
  app.use(cookieParser());
  app.enableCors({ origin: true, credentials: true });
  const cfg = loadConfig();
  // In gateway role, pipe the data plane to the per-country fabric services (cookie-parser
  // first so the proxy can read the session region; body stream stays intact for piping).
  if (cfg.fabricRole === 'gateway') app.use(makeGatewayProxy(cfg));
  if (cfg.fabricRole === 'cell') app.use(makeCellGuard(cfg));
  await app.listen(cfg.port);
  // eslint-disable-next-line no-console
  console.log(`anvaya-fabric [${cfg.fabricRole}${cfg.fabricRegion ? `:${cfg.fabricRegion}` : ''}] listening on :${cfg.port} · regions=${cfg.regions.map((r) => r.region).join(',') || 'none'}`);
}
void bootstrap();

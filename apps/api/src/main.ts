import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { loadConfig } from './config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(cookieParser());
  app.enableCors({ origin: true, credentials: true });
  const cfg = loadConfig();
  await app.listen(cfg.port);
  // eslint-disable-next-line no-console
  console.log(`anvaya-api listening on :${cfg.port} · regions=${cfg.regions.map((r) => r.region).join(',') || 'none'}`);
}
void bootstrap();

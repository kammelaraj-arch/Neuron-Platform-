import { Controller, Get, Inject } from '@nestjs/common';
import { APP_CONFIG } from './core.module';
import type { AppConfig } from './config';
import { RegionRouter } from './db/region-router';

@Controller()
export class HealthController {
  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig, private readonly router: RegionRouter) {}

  @Get('health')
  health() {
    return { status: 'ok', app: 'anvaya-api', regions: this.router.regions(), defaultRegion: this.cfg.defaultRegion };
  }
}

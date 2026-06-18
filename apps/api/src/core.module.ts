import { Global, Module } from '@nestjs/common';
import { loadConfig } from './config';
import { RegionRouter } from './db/region-router';

// Core providers shared app-wide: the loaded config + the RegionRouter (one per process).
export const APP_CONFIG = 'APP_CONFIG';

@Global()
@Module({
  providers: [
    { provide: APP_CONFIG, useFactory: () => loadConfig() },
    { provide: RegionRouter, useFactory: () => new RegionRouter(loadConfig()) },
  ],
  exports: [APP_CONFIG, RegionRouter],
})
export class CoreModule {}

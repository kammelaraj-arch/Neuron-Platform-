import { Global, Module } from '@nestjs/common';
import { loadConfig } from './config';
import { RegionRouter } from './db/region-router';
import { EncryptionService } from './crypto/encryption.service';
import { SettingsService } from './settings/settings.service';

// Core providers shared app-wide: config + RegionRouter + EncryptionService (envelope
// encryption at rest) + SettingsService (admin-managed integration secrets), one per process.
export const APP_CONFIG = 'APP_CONFIG';

@Global()
@Module({
  providers: [
    { provide: APP_CONFIG, useFactory: () => loadConfig() },
    { provide: RegionRouter, useFactory: () => new RegionRouter(loadConfig()) },
    EncryptionService,
    SettingsService,
  ],
  exports: [APP_CONFIG, RegionRouter, EncryptionService, SettingsService],
})
export class CoreModule {}

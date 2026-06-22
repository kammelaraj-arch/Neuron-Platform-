import { Global, Module } from '@nestjs/common';
import { loadConfig } from './config';
import { RegionRouter } from './db/region-router';
import { EncryptionService } from './crypto/encryption.service';
import { KeyService } from './crypto/key.service';
import { SettingsService } from './settings/settings.service';
import { APP_CONFIG } from './core.tokens';

// Core providers shared app-wide: config + RegionRouter + EncryptionService (envelope
// encryption at rest) + SettingsService (admin-managed integration secrets), one per process.
// APP_CONFIG lives in core.tokens (a leaf) and is re-exported here for existing importers.
export { APP_CONFIG };

@Global()
@Module({
  providers: [
    { provide: APP_CONFIG, useFactory: () => loadConfig() },
    { provide: RegionRouter, useFactory: () => new RegionRouter(loadConfig()) },
    EncryptionService,
    KeyService,
    SettingsService,
  ],
  exports: [APP_CONFIG, RegionRouter, EncryptionService, KeyService, SettingsService],
})
export class CoreModule {}

import { Module } from '@nestjs/common';
import { CoreModule } from './core.module';
import { AuthModule } from './auth/auth.module';
import { HealthController } from './health.controller';

@Module({ imports: [CoreModule, AuthModule], controllers: [HealthController] })
export class AppModule {}

import { Module } from '@nestjs/common';
import { CoreModule } from './core.module';
import { AccessModule } from './access/access.module';
import { AuthModule } from './auth/auth.module';
import { HealthController } from './health.controller';
import { ProfileController } from './profile/profile.controller';
import { FamilyController } from './family/family.controller';
import { RecordsController } from './records/records.controller';

@Module({
  imports: [CoreModule, AccessModule, AuthModule],
  controllers: [HealthController, ProfileController, FamilyController, RecordsController],
})
export class AppModule {}

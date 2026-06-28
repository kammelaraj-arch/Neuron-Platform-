import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { CoreModule } from './core.module';
import { AccessModule } from './access/access.module';
import { AuthModule } from './auth/auth.module';
import { AuditModule } from './audit/audit.module';
import { AuditInterceptor } from './audit/audit.interceptor';
import { LoggingInterceptor } from './observability/logging.interceptor';
import { HealthController } from './health.controller';
import { ProfileController } from './profile/profile.controller';
import { FamilyController } from './family/family.controller';
import { FamilyService } from './family/family.service';
import { MailSenderService } from './connect/mail-sender.service';
import { PlatformMailService } from './connect/platform-mail.service';
import { RecordsController } from './records/records.controller';
import { OpsController } from './ops/ops.controller';
import { AddressController } from './address/address.controller';
import { ConnectController } from './connect/connect.controller';
import { ContactsController } from './contacts/contacts.controller';
import { ContactsService } from './contacts/contacts.service';
import { FederationController } from './federation/federation.controller';
import { OrgFederationService } from './federation/org-federation.service';
import { AdminSettingsController } from './settings/admin-settings.controller';
import { TemplatesController } from './settings/templates.controller';
import { ExtractController } from './extract/extract.controller';
import { ClaimController } from './claim/claim.controller';
import { RequestsController } from './connect/requests.controller';
import { SecurityController, SecurityResetController } from './security/security.controller';

@Module({
  imports: [CoreModule, AccessModule, AuthModule, AuditModule],
  controllers: [HealthController, ProfileController, FamilyController, RecordsController, OpsController, AddressController, ConnectController, ContactsController, FederationController, AdminSettingsController, TemplatesController, ExtractController, ClaimController, RequestsController, SecurityController, SecurityResetController],
  // Built-in at every level: structured request logging + tamper-evident audit, globally.
  providers: [
    OrgFederationService,
    ContactsService,
    MailSenderService,
    PlatformMailService,
    FamilyService,
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule {}

import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service';

// Global so the audit interceptor (and any service) can append audit entries anywhere.
@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}

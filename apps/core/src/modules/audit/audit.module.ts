/**
 * The audit log, for core's features. AuditService (libs/common) writes each entry to core's
 * outbox; the Audit service stores and shows the log (ADR-0040). @Global so every feature can
 * use AuditService without importing this module.
 */
import { Global, Module } from '@nestjs/common';
import { AuditService } from '@app/common/audit/audit.service';

@Global()
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}

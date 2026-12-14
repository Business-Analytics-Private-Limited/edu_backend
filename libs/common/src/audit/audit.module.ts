/**
 * Makes AuditService available everywhere in a service (@Global), so any feature can write
 * audit entries without importing this module.
 */
import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service';

@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}

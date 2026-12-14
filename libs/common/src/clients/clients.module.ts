/**
 * The clients for calling other services (ADR-0040), available everywhere in a service:
 *   constructor(private readonly files: FilesClient) {}
 */
import { Global, Module } from '@nestjs/common';
import { AcademicClient } from './academic.client';
import { AttendanceClient } from './attendance.client';
import { EvaluationClient } from './evaluation.client';
import { FilesClient } from './files.client';
import { IdentityClient } from './identity.client';
import { ServiceClient } from './service-client';
import { StudentsClient } from './students.client';
import { TenantClient } from './tenant.client';

const CLIENTS = [
  ServiceClient,
  TenantClient,
  IdentityClient,
  AcademicClient,
  StudentsClient,
  EvaluationClient,
  AttendanceClient,
  FilesClient,
];

@Global()
@Module({ providers: CLIENTS, exports: CLIENTS })
export class ClientsModule {}

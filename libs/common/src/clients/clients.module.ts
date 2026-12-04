/**
 * The clients for calling other services (ADR-0040), available everywhere in a service:
 *   constructor(private readonly files: FilesClient) {}
 */
import { Global, Module } from '@nestjs/common';
import { FilesClient } from './files.client';
import { ServiceClient } from './service-client';
import { TenantClient } from './tenant.client';

const CLIENTS = [ServiceClient, TenantClient, FilesClient];

@Global()
@Module({ providers: CLIENTS, exports: CLIENTS })
export class ClientsModule {}

/**
 * The API gateway (ADR-0040): the only part of the backend reachable from outside. It sends each
 * request to the service that answers it. It holds no data and no business rules.
 */
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ServiceClient } from '@app/common/clients/service-client';
import { CallerContextService } from './caller-context.service';
import { GatewayService } from './gateway.service';
import { RouteTableService } from './route-table.service';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  providers: [ServiceClient, RouteTableService, CallerContextService, GatewayService],
})
export class GatewayModule {}

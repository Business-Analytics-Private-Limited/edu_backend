/**
 * Events between services (ADR-0040), for one service:
 *   - OutboxRelay sends this service's outbox (outbox_events) to the listeners;
 *   - EventHandlers + POST /internal/events receive other services' events.
 *
 * In the service's root module:   EventsModule.forService(PrismaService)
 */
import { DynamicModule, Global, Module, Type } from '@nestjs/common';
import { ClientsModule } from '../clients/clients.module';
import { ServiceClient } from '../clients/service-client';
import { EventHandlers } from './event-handlers';
import { EventsController } from './events.controller';
import { OutboxRelay, OutboxStore } from './outbox-relay';

@Global()
@Module({})
export class EventsModule {
  static forService(prisma: Type<OutboxStore>): DynamicModule {
    return {
      module: EventsModule,
      imports: [ClientsModule],
      controllers: [EventsController],
      providers: [
        EventHandlers,
        {
          provide: OutboxRelay,
          inject: [prisma, ServiceClient],
          useFactory: (store: OutboxStore, client: ServiceClient) => new OutboxRelay(store, client),
        },
      ],
      exports: [EventHandlers, OutboxRelay],
    };
  }
}

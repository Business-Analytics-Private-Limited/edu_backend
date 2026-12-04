/**
 * Where other services deliver events to this one (ADR-0040):
 *   POST /internal/events   { id, name, payload }
 * Internal only: the gateway never sends requests here.
 */
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { IsDefined, IsString, IsUUID } from 'class-validator';
import { InternalOnly } from '../decorators/access.decorators';
import { EventHandlers } from './event-handlers';

export class DeliveredEventDto {
  @IsUUID()
  id: string;

  @IsString()
  name: string;

  @IsDefined()
  payload: object;
}

@ApiExcludeController()
@InternalOnly()
@Controller('internal/events')
export class EventsController {
  constructor(private readonly handlers: EventHandlers) {}

  @Post()
  @HttpCode(204)
  async receive(@Body() event: DeliveredEventDto): Promise<void> {
    await this.handlers.dispatch(event);
  }
}

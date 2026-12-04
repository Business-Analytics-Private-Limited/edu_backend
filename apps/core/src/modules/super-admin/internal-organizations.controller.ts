/**
 * Organization facts other services need (ADR-0040). Internal only: the gateway never sends
 * requests here. Moves to the Tenant service with the organizations.
 *   GET /internal/organizations/names?ids=…&ids=…   [{ id, name }]
 */
import { Controller, Get, Query } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsUUID } from 'class-validator';
import { InternalOnly } from '@app/common/decorators/access.decorators';
import { PrismaService } from '../../prisma/prisma.service';

export class IdsQuery {
  /** One or more ids (?ids=a&ids=b). */
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  ids: string[];
}

@ApiExcludeController()
@InternalOnly()
@Controller('internal/organizations')
export class InternalOrganizationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('names')
  names(@Query() query: IdsQuery) {
    return this.prisma.forAllOrganizations((db) =>
      db.organization.findMany({
        where: { id: { in: query.ids } },
        select: { id: true, name: true },
      }),
    );
  }
}

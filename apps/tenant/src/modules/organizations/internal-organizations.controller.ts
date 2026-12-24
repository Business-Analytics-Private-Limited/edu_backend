/**
 * Organization facts other services need (ADR-0040). Internal only: the gateway never sends
 * requests here.
 *
 *   GET   /internal/organizations?status=&module=   ids, e.g. active ones with a module on
 *   GET   /internal/organizations/names?ids=…        [{ id, name }]
 *   GET   /internal/organizations/:id                the organization, its settings and modules
 *   PATCH /internal/organizations/:id/settings       settings changed from another service's
 *                                                    screen (that service writes the audit entry)
 */
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { IsArray, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { InternalOnly } from '@app/common/decorators/access.decorators';
import { IdsQuery } from '@app/common/dto/internal.dto';
import { OrganizationsInternalService } from './organizations-internal.service';

export class OrganizationFilter {
  @IsOptional()
  @IsIn(['ACTIVE', 'SUSPENDED'])
  status?: 'ACTIVE' | 'SUSPENDED';

  @IsOptional()
  @IsString()
  module?: string;
}

export class SettingsDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  levelNames?: string[];

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  weeklyOffDays?: number[];

  @IsOptional()
  @IsString()
  timeZone?: string;

  @IsOptional()
  @IsIn(['MANUAL', 'AUTOMATIC'])
  admissionNumbering?: 'MANUAL' | 'AUTOMATIC';

  @IsOptional()
  @IsString()
  admissionNoPattern?: string | null;
}

@ApiExcludeController()
@InternalOnly()
@Controller('internal/organizations')
export class InternalOrganizationsController {
  constructor(private readonly organizations: OrganizationsInternalService) {}

  @Get()
  ids(@Query() filter: OrganizationFilter) {
    return this.organizations.ids(filter);
  }

  @Get('names')
  names(@Query() query: IdsQuery) {
    return this.organizations.names(query.ids);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.organizations.get(id);
  }

  @Patch(':id/settings')
  updateSettings(@Param('id', ParseUUIDPipe) id: string, @Body() body: SettingsDto) {
    return this.organizations.updateSettings(id, body);
  }
}

/**
 * For the gateway only (ADR-0040):
 *   POST /internal/callers/resolve   { token }  →  the CurrentUser, or 401 with the reason
 */
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';
import { InternalOnly } from '@app/common/decorators/access.decorators';
import { CallerService } from './caller.service';

export class ResolveCallerDto {
  @IsString()
  @MaxLength(4000)
  token: string;
}

@ApiExcludeController()
@InternalOnly()
@Controller('internal/callers')
export class CallerController {
  constructor(private readonly callers: CallerService) {}

  @Post('resolve')
  @HttpCode(200)
  resolve(@Body() body: ResolveCallerDto) {
    return this.callers.resolve(body.token);
  }
}

/**
 * The Files service's endpoints. Internal only (ADR-0040): people reach files through the
 * service that owns the document (e.g. GET /api/v1/students/:id/documents/:docId/file in
 * Students), which checks who may see it and then calls these for that person.
 *
 *   POST   /internal/files               { organizationId, originalName, contentBase64 }
 *   GET    /internal/files/:id           the file's details
 *   GET    /internal/files/:id/content   the bytes
 *   DELETE /internal/files/:id           deletes it (fine if already gone)
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { IsBase64, IsString, IsUUID, MaxLength } from 'class-validator';
import type { Request, Response } from 'express';
import type { CurrentUser } from '@app/common/current-user';
import { InternalOnly } from '@app/common/decorators/access.decorators';
import { FileCaller, FilesService } from './files.service';

export class SaveFileDto {
  @IsUUID()
  organizationId: string;

  @IsString()
  @MaxLength(255)
  originalName: string;

  /** The file's bytes, base64 encoded (at most 5 MB once decoded). */
  @IsBase64()
  contentBase64: string;
}

/** The person (or service) the call is made for. */
function callerOf(req: Request): FileCaller {
  const { user, service } = req as Request & { user?: CurrentUser; service?: string };
  return user ? { user } : { service: String(service) };
}

@ApiExcludeController()
@InternalOnly()
@Controller('internal/files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post()
  save(@Body() body: SaveFileDto, @Req() req: Request) {
    const bytes = Buffer.from(body.contentBase64, 'base64');
    return this.files.save(body.organizationId, body.originalName, bytes, callerOf(req));
  }

  @Get(':id')
  find(@Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    return this.files.find(id, callerOf(req));
  }

  @Get(':id/content')
  async content(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { file, stream } = await this.files.open(id, callerOf(req));
    res.set({ 'Content-Type': file.mimeType, 'Content-Length': String(file.sizeBytes) });
    return new StreamableFile(stream);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: Request): Promise<void> {
    await this.files.remove(id, callerOf(req));
  }
}

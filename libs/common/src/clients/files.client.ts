/**
 * Calls to the Files service (stored files: student documents, the report card logo;
 * ADR-0023, ADR-0040).
 *
 *   const file = await files.save(organizationId, upload, user);   // checks and stores
 *   const { file, stream } = await files.open(fileId, user);        // to send it back
 *   await files.remove([fileId], user);                              // after the DB change
 *
 * The file is stored first and the record that points to it is saved after; when saving the
 * record fails, remove the file again (see documents.service.ts in Students).
 */
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Readable } from 'node:stream';
import type { CurrentUser } from '../current-user';
import { ServiceClient } from './service-client';

/** An uploaded file as the upload handler gives it (multer, kept in memory). */
export interface Upload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/** The largest file accepted (5 MB). Upload handlers stop reading beyond it. */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** 400 unless an upload is a PNG or JPG, by its first bytes: the images a PDF can hold. */
export function assertPngOrJpg(upload: Upload | undefined, what: string) {
  const head = upload?.buffer?.toString('hex', 0, 4) ?? '';
  if (upload && !head.startsWith('89504e47') && !head.startsWith('ffd8ff')) {
    throw new BadRequestException(`${what} must be a PNG or JPG image`);
  }
}

export interface StoredFileInfo {
  id: string;
  organizationId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
}

@Injectable()
export class FilesClient {
  private readonly logger = new Logger(FilesClient.name);

  constructor(private readonly client: ServiceClient) {}

  /** Checks and stores an upload. 400 with the reason when it isn't accepted. */
  save(organizationId: string, upload: Upload | undefined, actor: CurrentUser) {
    if (!upload || upload.size === 0) throw new BadRequestException('Choose a file');
    if (upload.size > MAX_FILE_BYTES) throw new BadRequestException('The file is bigger than 5 MB');
    return this.client.post<StoredFileInfo>('files', '/internal/files', {
      as: actor,
      body: {
        organizationId,
        originalName: upload.originalname,
        contentBase64: upload.buffer.toString('base64'),
      },
    });
  }

  /** The file's details and a stream of its bytes. */
  async open(fileId: string, actor: CurrentUser | null) {
    const file = await this.client.get<StoredFileInfo>('files', `/internal/files/${fileId}`, {
      as: actor,
    });
    const res = await this.client.raw('files', 'GET', `/internal/files/${fileId}/content`, {
      as: actor,
      timeoutMs: 60_000,
    });
    const stream = Readable.fromWeb(res.body as import('node:stream/web').ReadableStream);
    return { file, stream };
  }

  /** The file's bytes (small files, e.g. a logo to put into a PDF). */
  async read(fileId: string, actor: CurrentUser | null): Promise<Buffer> {
    const res = await this.client.raw('files', 'GET', `/internal/files/${fileId}/content`, {
      as: actor,
    });
    return Buffer.from(await res.arrayBuffer());
  }

  /**
   * Deletes stored files. Call it AFTER the database change is saved, so a failed transaction
   * never loses a file; a file left behind is harmless and only logged.
   */
  async remove(fileIds: string[], actor: CurrentUser | null): Promise<void> {
    for (const id of fileIds) {
      await this.client
        .delete('files', `/internal/files/${id}`, { as: actor })
        .catch((error: Error) =>
          this.logger.warn(`Could not delete stored file ${id}: ${error.message}`),
        );
    }
  }
}

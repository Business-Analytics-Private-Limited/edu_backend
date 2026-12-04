/**
 * WHERE THE BYTES ARE KEPT (ADR-0023): a folder on the server (STORAGE_DIR, default ./storage),
 * one sub-folder per organization, each file named by a random id: never the uploaded name,
 * never inside the website. To move to cloud storage later (S3, MinIO), only this file changes.
 */
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createReadStream, ReadStream } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';

@Injectable()
export class Storage {
  private readonly logger = new Logger(Storage.name);
  private readonly root: string;

  constructor(config: ConfigService) {
    this.root = resolve(config.get<string>('STORAGE_DIR') ?? './storage');
  }

  /** Writes new bytes; never replaces an existing file. */
  async write(storageKey: string, bytes: Buffer): Promise<void> {
    const path = this.pathOf(storageKey);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes, { flag: 'wx' });
  }

  read(storageKey: string): ReadStream {
    return createReadStream(this.pathOf(storageKey));
  }

  /** Deletes bytes; a file that can't be deleted is only logged. */
  async remove(storageKey: string): Promise<void> {
    await unlink(this.pathOf(storageKey)).catch((error: Error) =>
      this.logger.warn(`Could not delete stored file ${storageKey}: ${error.message}`),
    );
  }

  /** The disk path for a key, refusing anything that would point outside the storage folder. */
  pathOf(storageKey: string): string {
    const path = resolve(this.root, storageKey);
    if (!path.startsWith(this.root + sep)) throw new BadRequestException('Bad file path');
    return path;
  }
}

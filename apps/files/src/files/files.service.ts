/**
 * FILE STORAGE (ADR-0023, ADR-0040): checks uploads, stores them and gives them back.
 *
 * Only PDF, JPEG and PNG up to 5 MB are accepted, and the CONTENT is checked (not just the
 * name). The database row (stored_files) keeps the original name, type, size and SHA-256; the
 * bytes are in the storage (storage.ts).
 *
 * Files belong to an organization: a person may only reach their own organization's files. The
 * services that keep documents (Students, Evaluation) decide who may see which document; they
 * call this service for the person (internal calls only, files.controller.ts).
 */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { CurrentUser } from '@app/common/current-user';
import { PrismaService } from '../prisma/prisma.service';
import { Storage } from './storage';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** The kinds of file accepted, recognised by their first bytes. */
const KINDS = [
  { mime: 'application/pdf', ext: 'pdf', starts: Buffer.from('%PDF') },
  { mime: 'image/jpeg', ext: 'jpg', starts: Buffer.from([0xff, 0xd8, 0xff]) },
  { mime: 'image/png', ext: 'png', starts: Buffer.from([0x89, 0x50, 0x4e, 0x47]) },
];

/** Who asks: a person (only their organization's files) or a service (any file). */
export type FileCaller = { user: CurrentUser } | { service: string };

const PUBLIC_FIELDS = {
  id: true,
  organizationId: true,
  originalName: true,
  mimeType: true,
  sizeBytes: true,
  sha256: true,
  createdAt: true,
} as const;

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: Storage,
  ) {}

  /** Checks an upload, writes it to the storage and records it. */
  async save(organizationId: string, originalName: string, bytes: Buffer, caller: FileCaller) {
    this.assertOrganization(caller, organizationId);
    if (bytes.length === 0) throw new BadRequestException('Choose a file');
    if (bytes.length > MAX_FILE_BYTES)
      throw new BadRequestException('The file is bigger than 5 MB');
    const kind = KINDS.find((k) => bytes.subarray(0, k.starts.length).equals(k.starts));
    if (!kind) throw new BadRequestException('Only PDF, JPG or PNG files are accepted');

    const storageKey = `${organizationId}/${randomUUID()}.${kind.ext}`;
    await this.storage.write(storageKey, bytes);
    try {
      return await this.prisma.forOrganization(organizationId, (db) =>
        db.storedFile.create({
          data: {
            organizationId,
            originalName: cleanName(originalName, kind.ext),
            mimeType: kind.mime,
            sizeBytes: bytes.length,
            sha256: createHash('sha256').update(bytes).digest('hex'),
            storageKey,
            createdBy: 'user' in caller ? caller.user.id : organizationId,
          },
          select: PUBLIC_FIELDS,
        }),
      );
    } catch (error) {
      await this.storage.remove(storageKey); // don't leave a file the database doesn't know
      throw error;
    }
  }

  /** A file's details. 404 for a file of another organization. */
  async find(fileId: string, caller: FileCaller) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { storageKey, createdBy, ...details } = await this.findRow(fileId, caller);
    return details;
  }

  /** The file's details and a stream of its bytes. */
  async open(fileId: string, caller: FileCaller) {
    const file = await this.findRow(fileId, caller);
    return { file, stream: this.storage.read(file.storageKey) };
  }

  /** Deletes a file (details and bytes). Deleting a file that is already gone is fine. */
  async remove(fileId: string, caller: FileCaller): Promise<void> {
    const file = await this.findRow(fileId, caller).catch(() => null);
    if (!file) return;
    await this.prisma.forOrganization(file.organizationId, (db) =>
      db.storedFile.deleteMany({ where: { id: file.id } }),
    );
    // Only once the database change is saved: a leftover file is harmless, a lost one isn't.
    await this.storage.remove(file.storageKey);
  }

  private async findRow(fileId: string, caller: FileCaller) {
    const file =
      'user' in caller
        ? await this.prisma.forOrganization(caller.user.organizationId ?? '', (db) =>
            db.storedFile.findFirst({
              where: { id: fileId, organizationId: caller.user.organizationId ?? '' },
            }),
          )
        : await this.prisma.forAllOrganizations((db) =>
            db.storedFile.findUnique({ where: { id: fileId } }),
          );
    if (!file) throw new NotFoundException('File not found');
    return file;
  }

  private assertOrganization(caller: FileCaller, organizationId: string) {
    if ('user' in caller && caller.user.organizationId !== organizationId) {
      throw new NotFoundException('Organization not found');
    }
  }
}

/** A safe display name: no folders, no odd characters, the right extension. */
export function cleanName(name: string, ext: string): string {
  const base = (name.split(/[\\/]/).pop() ?? 'file').replace(/[^\w.\- ()]/g, '_').slice(0, 100);
  return base.toLowerCase().endsWith(`.${ext}`) || (ext === 'jpg' && /\.jpe?g$/i.test(base))
    ? base
    : `${base}.${ext}`;
}

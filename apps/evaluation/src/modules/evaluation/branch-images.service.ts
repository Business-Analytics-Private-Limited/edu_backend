/**
 * EACH BRANCH'S PRINCIPAL'S SIGNATURE AND STAMP (ADR-0043), printed at the foot of its report cards
 * and progress reports. The images are kept by the Files service; this service keeps their ids.
 *
 * Seeing and changing them needs "evaluation.settings.update" at the branch: a signature is not
 * for everyone who may see exams. (Every report card that is printed shows it, of course.)
 */
import { AcademicClient } from '@app/common/clients/academic.client';
import { assertPngOrJpg, FilesClient, type Upload } from '@app/common/clients/files.client';
import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '@app/common/audit/audit.service';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, can } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';

export type BranchImage = 'signature' | 'stamp';

/** The column that keeps each image's file id. */
const COLUMN = { signature: 'signatureFileId', stamp: 'stampFileId' } as const;
const NAME = { signature: "The principal's signature", stamp: 'The stamp' };

@Injectable()
export class BranchImagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly files: FilesClient,
    private readonly academic: AcademicClient,
  ) {}

  /** The branches whose images the user may change, and which images they have. */
  async list(organizationId: string, actor: CurrentUser) {
    const branches = (await this.academic.branches(organizationId)).filter((b) =>
      can(actor, 'evaluation.settings.update', { branchId: b.id }),
    );
    const rows = await this.prisma.forOrganization(organizationId, (db) =>
      db.branchReportCardImages.findMany({ where: { organizationId } }),
    );
    return branches.map((b) => {
      const row = rows.find((r) => r.branchId === b.id);
      return {
        branchId: b.id,
        name: b.name,
        hasSignature: !!row?.signatureFileId,
        hasStamp: !!row?.stampFileId,
      };
    });
  }

  /** The image itself, for the settings screen. */
  async open(organizationId: string, branchId: string, image: BranchImage, actor: CurrentUser) {
    assertCan(actor, 'evaluation.settings.update', { branchId });
    const row = await this.prisma.forOrganization(organizationId, (db) =>
      db.branchReportCardImages.findFirst({ where: { organizationId, branchId } }),
    );
    const fileId = row?.[COLUMN[image]];
    if (!fileId) throw new NotFoundException('No image');
    return this.files.open(fileId, actor);
  }

  /** Sets an image: a PNG or JPG, at most 5 MB. The old one's file is removed. */
  async set(
    organizationId: string,
    branchId: string,
    image: BranchImage,
    upload: Upload | undefined,
    actor: CurrentUser,
  ) {
    assertCan(actor, 'evaluation.settings.update', { branchId });
    await this.academic.branch(organizationId, branchId); // 404 for another organization's
    assertPngOrJpg(upload, NAME[image]);
    const file = await this.files.save(organizationId, upload, actor);
    try {
      await this.change(organizationId, branchId, image, file.id, actor);
    } catch (error) {
      await this.files.remove([file.id], actor); // the new file isn't used after all
      throw error;
    }
    return { saved: true };
  }

  async remove(organizationId: string, branchId: string, image: BranchImage, actor: CurrentUser) {
    assertCan(actor, 'evaluation.settings.update', { branchId });
    await this.academic.branch(organizationId, branchId);
    await this.change(organizationId, branchId, image, null, actor);
    return { removed: true };
  }

  /** The bytes of some branches' images, for a PDF. A file that is gone is left out. */
  async read(db: Db, organizationId: string, branchIds: string[]) {
    const rows = await db.branchReportCardImages.findMany({
      where: { organizationId, branchId: { in: branchIds } },
    });
    // As this service: the ids come from the organization's own settings.
    const bytes = (id: string | null) => (id ? this.files.read(id, null).catch(() => null) : null);
    const images = new Map<string, Record<BranchImage, Buffer | null>>();
    for (const row of rows) {
      images.set(row.branchId, {
        signature: await bytes(row.signatureFileId),
        stamp: await bytes(row.stampFileId),
      });
    }
    return images;
  }

  /** Saves the new file id (null = none), then removes the old file. */
  private async change(
    organizationId: string,
    branchId: string,
    image: BranchImage,
    fileId: string | null,
    actor: CurrentUser,
  ) {
    const old = await this.prisma.forOrganization(organizationId, async (db) => {
      const current = await db.branchReportCardImages.findFirst({
        where: { organizationId, branchId },
      });
      const data = { [COLUMN[image]]: fileId };
      await db.branchReportCardImages.upsert({
        where: { branchId },
        create: { organizationId, branchId, ...data },
        update: data,
      });
      await this.audit.log(db, actor, {
        action: `${fileId ? 'set' : 'remove'} ${image}`,
        entity: 'report_card_settings',
        entityId: branchId,
        branchId,
        details: {},
      });
      return current?.[COLUMN[image]] ?? null;
    });
    if (old) await this.files.remove([old], actor);
  }
}

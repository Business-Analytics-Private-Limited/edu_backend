/**
 * STUDENT DOCUMENTS (ADR-0023): the organization's document types, and each student's documents.
 *
 * Document types ("Transfer certificate", "Aadhaar copy", ...): one list for the whole
 * organization (ADR-0030), managed with "students.settings.update" for the whole organization. A type can be REQUIRED (shown as missing until uploaded) and
 * VISIBLE IN THE PORTAL (parents / students may see and download it).
 *
 * A student's documents, at the student's branch:
 *   view / download   students.document.view
 *   upload            students.document.create
 *   verify / reject   students.document.update
 *   delete            students.document.delete
 * Files are kept by FilesService (PDF, JPG, PNG up to 5 MB, content checked).
 */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@app/common/current-user';
import { assertCan, can, canSomewhere } from '@app/common/scope';
import { Db, PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '@app/common/audit/audit.service';
import { FilesClient, type Upload } from '@app/common/clients/files.client';
import { CreateDocumentTypeDto, ReviewDocumentDto, UpdateDocumentTypeDto } from './dto/student.dto';
import { findVisibleStudent, placeOf } from './placement';

const DOCUMENT_FIELDS = {
  id: true,
  status: true,
  note: true,
  uploadedByName: true,
  verifiedByName: true,
  verifiedAt: true,
  createdAt: true,
  documentType: { select: { id: true, name: true, visibleInPortal: true } },
  fileId: true,
  fileName: true,
  fileType: true,
  fileSize: true,
} as const;

/** A document as the API shows it: the file's details under "file", as before the split. */
function withFile<
  T extends { fileId: string; fileName: string; fileType: string; fileSize: number },
>(document: T) {
  const { fileId, fileName, fileType, fileSize, ...rest } = document;
  return {
    ...rest,
    file: { id: fileId, originalName: fileName, mimeType: fileType, sizeBytes: fileSize },
  };
}

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly files: FilesClient,
  ) {}

  // --- Document types ----------------------------------------------------------------------------

  listTypes(organizationId: string, actor: CurrentUser) {
    if (
      !canSomewhere(actor, 'students.document.view') &&
      !canSomewhere(actor, 'students.settings.update')
    ) {
      return Promise.resolve([]);
    }
    return this.prisma.forOrganization(organizationId, (db) =>
      db.documentType.findMany({
        where: { organizationId },
        orderBy: { name: 'asc' },
        include: { _count: { select: { documents: true } } },
      }),
    );
  }

  createType(organizationId: string, dto: CreateDocumentTypeDto, actor: CurrentUser) {
    assertCan(actor, 'students.settings.update', {});
    return this.prisma.forOrganization(organizationId, async (db) => {
      const type = await db.documentType.create({
        data: { ...dto, name: dto.name.trim(), organizationId },
      });
      await this.audit.log(db, actor, {
        action: 'create',
        entity: 'document_type',
        entityId: type.id,
        details: { name: type.name },
      });
      return type;
    });
  }

  updateType(organizationId: string, id: string, dto: UpdateDocumentTypeDto, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      await this.findType(db, organizationId, id);
      assertCan(actor, 'students.settings.update', {});
      const type = await db.documentType.update({
        where: { id },
        data: { ...dto, name: dto.name?.trim() },
      });
      await this.audit.log(db, actor, {
        action: 'update',
        entity: 'document_type',
        entityId: id,
        details: { ...dto },
      });
      return type;
    });
  }

  deleteType(organizationId: string, id: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const existing = await this.findType(db, organizationId, id);
      assertCan(actor, 'students.settings.update', {});
      if ((await db.studentDocument.count({ where: { documentTypeId: id } })) > 0) {
        throw new BadRequestException(
          'Students have documents of this type; mark it "not in use" instead',
        );
      }
      await db.documentType.delete({ where: { id } });
      await this.audit.log(db, actor, {
        action: 'delete',
        entity: 'document_type',
        entityId: id,
        details: { name: existing.name },
      });
      return { deleted: true };
    });
  }

  // --- A student's documents -----------------------------------------------------------------------

  /** The student's documents, and the required types still missing. */
  list(organizationId: string, studentId: string, actor: CurrentUser) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const student = await findVisibleStudent(db, organizationId, studentId, actor);
      if (!can(actor, 'students.document.view', placeOf(student))) {
        throw new NotFoundException('Student not found');
      }
      const [documents, required] = await Promise.all([
        db.studentDocument.findMany({
          where: { studentId },
          select: DOCUMENT_FIELDS,
          orderBy: { createdAt: 'desc' },
        }),
        db.documentType.findMany({
          where: { organizationId, isRequired: true, isActive: true },
          select: { id: true, name: true },
        }),
      ]);
      const have = new Set(
        documents.filter((d) => d.status !== 'REJECTED').map((d) => d.documentType.id),
      );
      return {
        documents: documents.map(withFile),
        missing: required.filter((t) => !have.has(t.id)),
      };
    });
  }

  async upload(
    organizationId: string,
    studentId: string,
    documentTypeId: string,
    upload: Upload | undefined,
    actor: CurrentUser,
  ) {
    let savedFileId: string | undefined;
    try {
      return await this.prisma.forOrganization(organizationId, async (db) => {
        const student = await findVisibleStudent(db, organizationId, studentId, actor);
        const place = placeOf(student);
        assertCan(actor, 'students.document.create', place);
        const type = await db.documentType.findFirst({
          where: { id: documentTypeId, organizationId },
        });
        if (!type) throw new BadRequestException("Choose one of the organization's document types");
        if (!type.isActive) throw new BadRequestException(`${type.name} is not in use any more`);

        const file = await this.files.save(organizationId, upload, actor);
        savedFileId = file.id;
        const document = await db.studentDocument.create({
          data: {
            organizationId,
            studentId,
            documentTypeId,
            fileId: file.id,
            fileName: file.originalName,
            fileType: file.mimeType,
            fileSize: file.sizeBytes,
            uploadedBy: actor.id,
            uploadedByName: actor.name,
          },
          select: DOCUMENT_FIELDS,
        });
        await this.audit.log(db, actor, {
          action: 'upload document',
          entity: 'student',
          entityId: studentId,
          ...place,
          details: { type: type.name, file: file.originalName, size: file.sizeBytes },
        });
        return withFile(document);
      });
    } catch (error) {
      // The transaction failed after the file was stored: remove the orphan.
      if (savedFileId) await this.files.remove([savedFileId], actor);
      throw error;
    }
  }

  review(
    organizationId: string,
    studentId: string,
    documentId: string,
    dto: ReviewDocumentDto,
    actor: CurrentUser,
  ) {
    return this.prisma.forOrganization(organizationId, async (db) => {
      const student = await findVisibleStudent(db, organizationId, studentId, actor);
      const place = placeOf(student);
      assertCan(actor, 'students.document.update', place);
      const existing = await this.findDocument(db, studentId, documentId);
      if (dto.status === 'REJECTED' && !dto.note?.trim()) {
        throw new BadRequestException('Say why the document is rejected');
      }
      const document = await db.studentDocument.update({
        where: { id: documentId },
        data: {
          status: dto.status,
          note: dto.note?.trim() || null,
          verifiedBy: actor.id,
          verifiedByName: actor.name,
          verifiedAt: new Date(),
        },
        select: DOCUMENT_FIELDS,
      });
      await this.audit.log(db, actor, {
        action: dto.status === 'VERIFIED' ? 'verify document' : 'reject document',
        entity: 'student',
        entityId: studentId,
        ...place,
        details: { type: existing.documentType.name, note: dto.note },
      });
      return withFile(document);
    });
  }

  async delete(organizationId: string, studentId: string, documentId: string, actor: CurrentUser) {
    const fileId = await this.prisma.forOrganization(organizationId, async (db) => {
      const student = await findVisibleStudent(db, organizationId, studentId, actor);
      const place = placeOf(student);
      assertCan(actor, 'students.document.delete', place);
      const existing = await this.findDocument(db, studentId, documentId);
      await db.studentDocument.delete({ where: { id: documentId } });
      await this.audit.log(db, actor, {
        action: 'delete document',
        entity: 'student',
        entityId: studentId,
        ...place,
        details: { type: existing.documentType.name, file: existing.fileName },
      });
      return existing.fileId;
    });
    await this.files.remove([fileId], actor); // only once the database change is saved
    return { deleted: true };
  }

  /** The file of a student's document, for downloading. */
  async download(
    organizationId: string,
    studentId: string,
    documentId: string,
    actor: CurrentUser,
  ) {
    const fileId = await this.prisma.forOrganization(organizationId, async (db) => {
      const student = await findVisibleStudent(db, organizationId, studentId, actor);
      if (!can(actor, 'students.document.view', placeOf(student))) {
        throw new NotFoundException('Document not found');
      }
      const document = await this.findDocument(db, studentId, documentId);
      // Who looked at which document is recorded too (ADR-0027): ID copies are sensitive.
      await this.audit.log(db, actor, {
        action: 'download document',
        entity: 'student',
        entityId: studentId,
        ...placeOf(student),
        details: { documentId },
      });
      return document.fileId;
    });
    return this.files.open(fileId, actor);
  }

  // --- Portal (parents and students) ----------------------------------------------------------

  /** Documents of a linked student whose type is visible in the portal. */
  portalList(actor: CurrentUser, studentId: string) {
    this.checkLinked(actor, studentId);
    return this.prisma.forOrganization(actor.organizationId!, async (db) => {
      const documents = await db.studentDocument.findMany({
        where: { studentId, documentType: { visibleInPortal: true } },
        select: DOCUMENT_FIELDS,
        orderBy: { createdAt: 'desc' },
      });
      return documents.map(withFile);
    });
  }

  async portalDownload(actor: CurrentUser, studentId: string, documentId: string) {
    this.checkLinked(actor, studentId);
    const fileId = await this.prisma.forOrganization(actor.organizationId!, async (db) => {
      const document = await db.studentDocument.findFirst({
        where: { id: documentId, studentId, documentType: { visibleInPortal: true } },
      });
      if (!document) throw new NotFoundException('Document not found');
      const student = await db.student.findUniqueOrThrow({ where: { id: studentId } });
      await this.audit.log(db, actor, {
        action: 'download document',
        entity: 'student',
        entityId: studentId,
        ...placeOf(student),
        details: { documentId, viaPortal: true },
      });
      return document.fileId;
    });
    return this.files.open(fileId, actor);
  }

  // --- Helpers ---------------------------------------------------------------------------------

  private checkLinked(actor: CurrentUser, studentId: string) {
    if (!actor.studentIds.includes(studentId)) throw new NotFoundException('Student not found');
  }

  private async findType(db: Db, organizationId: string, id: string) {
    const type = await db.documentType.findFirst({ where: { id, organizationId } });
    if (!type) throw new NotFoundException('Document type not found');
    return type;
  }

  private async findDocument(db: Db, studentId: string, documentId: string) {
    const document = await db.studentDocument.findFirst({
      where: { id: documentId, studentId },
      include: { documentType: true },
    });
    if (!document) throw new NotFoundException('Document not found');
    return document;
  }
}

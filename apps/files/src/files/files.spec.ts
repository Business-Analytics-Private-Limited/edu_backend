/**
 * Unit tests of the Files service: only PDF / JPG / PNG up to 5 MB, a file of another
 * organization is "not found", the bytes are removed when the database refuses, and file names
 * are made safe.
 */
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { fake, fakePrisma, ORG, OTHER_ORG, staff } from '@app/common/testing/fakes';
import { FilesController, SaveFileDto } from './files.controller';
import { cleanName, FilesService } from './files.service';
import { Storage } from './storage';

const PDF = Buffer.from('%PDF-1.7 test');
const user = staff();
const row = {
  id: 'f1',
  organizationId: ORG,
  originalName: 'tc.pdf',
  mimeType: 'application/pdf',
  sizeBytes: PDF.length,
  sha256: 'x',
  createdAt: new Date(),
  storageKey: `${ORG}/k.pdf`,
  createdBy: user.id,
};

function setup() {
  const prisma = fakePrisma();
  const storage = fake<Storage>();
  return { prisma, storage, files: new FilesService(prisma as never, storage) };
}

describe('FilesService', () => {
  it('stores a PDF and its details', async () => {
    const { prisma, storage, files } = setup();
    prisma.db.storedFile.create.mockResolvedValue({ id: 'f1' });
    await expect(files.save(ORG, 'C:\\docs\\TC', PDF, { user })).resolves.toEqual({ id: 'f1' });
    const data = prisma.db.storedFile.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      originalName: 'TC.pdf',
      mimeType: 'application/pdf',
      createdBy: user.id,
    });
    expect(storage.write).toHaveBeenCalledWith(data.storageKey, PDF);
  });

  it('records a service as the organization when no person saved it', async () => {
    const { prisma, files } = setup();
    await files.save(ORG, 'a.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 1]), {
      service: 'students',
    });
    expect(prisma.db.storedFile.create.mock.calls[0][0].data.createdBy).toBe(ORG);
  });

  it('refuses empty, too big and other kinds of files, and other organizations', async () => {
    const { files } = setup();
    await expect(files.save(ORG, 'a', Buffer.alloc(0), { user })).rejects.toThrow('Choose a file');
    await expect(files.save(ORG, 'a', Buffer.alloc(6 * 1024 * 1024), { user })).rejects.toThrow(
      '5 MB',
    );
    await expect(files.save(ORG, 'a.exe', Buffer.from('MZ'), { user })).rejects.toThrow(
      BadRequestException,
    );
    await expect(files.save(OTHER_ORG, 'a', PDF, { user })).rejects.toThrow(NotFoundException);
  });

  it("removes the bytes when the database doesn't take the file", async () => {
    const { prisma, storage, files } = setup();
    prisma.db.storedFile.create.mockRejectedValue(new Error('db down'));
    await expect(
      files.save(ORG, 'x.jpg', Buffer.from([0xff, 0xd8, 0xff, 0]), { user }),
    ).rejects.toThrow('db down');
    expect(storage.remove).toHaveBeenCalled();
  });

  it("finds and opens a file of the person's organization, any file for a service", async () => {
    const { prisma, storage, files } = setup();
    prisma.db.storedFile.findFirst.mockResolvedValue(row);
    prisma.db.storedFile.findUnique.mockResolvedValue(row);
    const details = await files.find('f1', { user });
    expect(details).not.toHaveProperty('storageKey');
    expect(prisma.db.storedFile.findFirst.mock.calls[0][0].where).toEqual({
      id: 'f1',
      organizationId: ORG,
    });
    await files.open('f1', { service: 'evaluation' });
    expect(storage.read).toHaveBeenCalledWith(row.storageKey);
    prisma.db.storedFile.findFirst.mockResolvedValue(null);
    await expect(files.find('f1', { user: staff([], { organizationId: null }) })).rejects.toThrow(
      'File not found',
    );
  });

  it('removes a file, and does nothing for one already gone', async () => {
    const { prisma, storage, files } = setup();
    prisma.db.storedFile.findFirst.mockResolvedValue(row);
    await files.remove('f1', { user });
    expect(prisma.db.storedFile.deleteMany).toHaveBeenCalledWith({ where: { id: 'f1' } });
    expect(storage.remove).toHaveBeenCalledWith(row.storageKey);
    prisma.db.storedFile.findFirst.mockResolvedValue(null);
    await files.remove('f2', { user });
    expect(prisma.db.storedFile.deleteMany).toHaveBeenCalledTimes(1);
  });

  it('makes file names safe and gives them the right extension', () => {
    expect(cleanName('../../etc/pass<wd>', 'pdf')).toBe('pass_wd_.pdf');
    expect(cleanName('photo.JPEG', 'jpg')).toBe('photo.JPEG');
    expect(cleanName('scan.png', 'png')).toBe('scan.png');
    expect(cleanName('', 'pdf')).toBe('.pdf');
  });
});

describe('Storage', () => {
  let dir: string;
  beforeAll(() => (dir = mkdtempSync(join(tmpdir(), 'files-'))));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const storage = () => new Storage({ get: () => dir } as unknown as ConfigService);

  it('writes, reads and removes bytes under STORAGE_DIR', async () => {
    const s = storage();
    await s.write('org/a.pdf', PDF);
    expect(readFileSync(join(dir, 'org/a.pdf'))).toEqual(PDF);
    const chunks: Buffer[] = [];
    for await (const chunk of s.read('org/a.pdf')) chunks.push(chunk as Buffer);
    expect(Buffer.concat(chunks)).toEqual(PDF);
    await s.remove('org/a.pdf');
    await s.remove('org/a.pdf'); // only a warning the second time
    await expect(s.write('org/b.pdf', PDF).then(() => s.write('org/b.pdf', PDF))).rejects.toThrow();
  });

  it('refuses a path outside its folder, and defaults to ./storage', () => {
    expect(() => storage().pathOf('../escape')).toThrow('Bad file path');
    expect(new Storage({ get: () => undefined } as unknown as ConfigService).pathOf('a')).toContain(
      'storage',
    );
  });
});

describe('FilesController', () => {
  const req = (who: object) => who as never;

  it('passes the caller on: a person or a service', async () => {
    const files = fake<FilesService>();
    const controller = new FilesController(files);
    const body = Object.assign(new SaveFileDto(), {
      organizationId: ORG,
      originalName: 'a.pdf',
      contentBase64: PDF.toString('base64'),
    });
    await controller.save(body, req({ user }));
    expect(files.save).toHaveBeenCalledWith(ORG, 'a.pdf', PDF, { user });
    await controller.find('f1', req({ service: 'students' }));
    expect(files.find).toHaveBeenCalledWith('f1', { service: 'students' });
    await controller.remove('f1', req({ user }));
    expect(files.remove).toHaveBeenCalledWith('f1', { user });
  });

  it('sends the content with its type and size', async () => {
    const files = fake<FilesService>();
    files.open.mockResolvedValue({ file: row, stream: Readable.from(['x']) } as never);
    const res = { set: jest.fn() };
    await new FilesController(files).content('f1', req({ user }), res as never);
    expect(res.set).toHaveBeenCalledWith({
      'Content-Type': 'application/pdf',
      'Content-Length': String(PDF.length),
    });
  });
});

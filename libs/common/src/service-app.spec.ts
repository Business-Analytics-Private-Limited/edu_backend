/**
 * Unit tests of createServiceApp: the /api/v1 prefix, internal paths without it, validation of
 * bodies, database errors as clear answers, and the service's own API document.
 */
import { Body, Controller, Get, Module, Post } from '@nestjs/common';
import { IsString } from 'class-validator';
import request from 'supertest';
import { createServiceApp } from './service-app';

class NameDto {
  @IsString()
  name: string;
}

@Controller()
class ProbeController {
  @Get('things')
  things() {
    return ['a'];
  }

  @Post('things')
  create(@Body() body: NameDto) {
    return body;
  }

  @Get('internal/ping')
  ping() {
    return 'pong';
  }

  @Get('iclock/cdata')
  device() {
    return 'OK';
  }

  @Get('duplicate')
  duplicate() {
    throw Object.assign(new Error('dup'), {
      name: 'PrismaClientKnownRequestError',
      code: 'P2002',
      meta: { target: ['code'] },
    });
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

describe('createServiceApp', () => {
  let server: Parameters<typeof request>[0];
  let close: () => Promise<void>;

  beforeAll(async () => {
    const app = await createServiceApp(ProbeModule, {
      name: 'audit',
      title: 'Probe',
      logger: false,
      unprefixedPaths: ['iclock/cdata'],
      beforeBodyParsers: () => undefined,
    });
    await app.init();
    server = app.getHttpServer();
    close = () => app.close();
  });
  afterAll(() => close());

  it('serves public routes under /api/v1 and internal ones without', async () => {
    await request(server).get('/api/v1/things').expect(200, ['a']);
    await request(server).get('/things').expect(404);
    await request(server).get('/internal/ping').expect(200);
    await request(server).get('/iclock/cdata').expect(200);
  });

  it('checks bodies against their DTO', async () => {
    await request(server).post('/api/v1/things').send({ name: 'x' }).expect(201, { name: 'x' });
    await request(server).post('/api/v1/things').send({ name: 1 }).expect(400);
    await request(server).post('/api/v1/things').send({ name: 'x', extra: 1 }).expect(400);
  });

  it('turns a duplicate into 409', async () => {
    const res = await request(server).get('/api/v1/duplicate').expect(409);
    expect(res.body.message).toBe('This code is already used');
  });

  it('publishes its API document for the gateway', async () => {
    const res = await request(server).get('/api/docs-json').expect(200);
    expect(res.body.info.title).toBe('Probe');
    expect(Object.keys(res.body.paths)).toContain('/api/v1/things');
  });
});

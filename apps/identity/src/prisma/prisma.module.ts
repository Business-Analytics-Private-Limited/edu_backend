import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

/** Makes PrismaService available to the whole service. */
@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}

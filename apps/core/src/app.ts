/**
 * Builds the core service's app (the part of the old single backend not yet moved to its own
 * service, ADR-0040). Used by main.ts and by the end-to-end tests.
 */
import { text } from 'express';
import { createServiceApp } from '@app/common/service-app';
import { AppModule } from './app.module';

export function createApp(options: { logger?: false } = {}) {
  return createServiceApp(AppModule, {
    name: 'core',
    title: 'Core service',
    ...options,
    // Biometric devices' "iclock" push protocol: ZKTeco / eSSL devices always call /iclock/...
    // (ADR-0039), and send plain text lines, not JSON.
    unprefixedPaths: ['iclock/cdata', 'iclock/getrequest', 'iclock/devicecmd'],
    beforeBodyParsers: (app) => app.use('/iclock', text({ type: '*/*', limit: '2mb' })),
  });
}

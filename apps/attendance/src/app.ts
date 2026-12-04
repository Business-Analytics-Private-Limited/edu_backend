/**
 * Builds the Attendance service's app. Used by main.ts and by the end-to-end tests.
 */
import { text } from 'express';
import { createServiceApp } from '@app/common/service-app';
import { AppModule } from './app.module';

export function createApp(options: { logger?: false } = {}) {
  return createServiceApp(AppModule, {
    name: 'attendance',
    title: 'Attendance service',
    ...options,
    // Biometric devices' "iclock" push protocol: ZKTeco / eSSL devices always call /iclock/...
    // (ADR-0039), and send plain text lines, not JSON.
    unprefixedPaths: ['iclock/cdata', 'iclock/getrequest', 'iclock/devicecmd'],
    beforeBodyParsers: (app) => app.use('/iclock', text({ type: '*/*', limit: '2mb' })),
  });
}

/**
 * Builds the Files service's app. Used by main.ts and by the end-to-end tests.
 */
import { createServiceApp } from '@app/common/service-app';
import { AppModule } from './app.module';

export function createApp(options: { logger?: false } = {}) {
  return createServiceApp(AppModule, {
    name: 'files',
    title: 'Files service',
    bodyLimit: '8mb',
    ...options,
  });
}

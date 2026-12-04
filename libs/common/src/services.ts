/**
 * THE LIST OF SERVICES (ADR-0040): each one's name, the setting that holds its address, and the
 * port it uses on a developer's machine.
 *
 * The gateway sends every request to one of these; services call each other through the
 * clients in libs/common/src/clients, which read the same settings.
 *
 * To add a service: add it here, create apps/<name>/ (copy a small one, e.g. apps/audit), and add
 * it to nest-cli.json, docker-compose.yml and scripts/dev-local.mjs.
 */
export interface ServiceInfo {
  /** Folder name under apps/, e.g. "students". */
  name: ServiceName;
  /** The setting with the service's address, e.g. STUDENTS_URL=http://localhost:3104. */
  urlSetting: string;
  /** The port on a developer's machine (each service has its own). */
  port: number;
}

export type ServiceName =
  | 'core'
  | 'tenant'
  | 'identity'
  | 'academic'
  | 'students'
  | 'attendance'
  | 'evaluation'
  | 'files'
  | 'audit'
  | 'portal';

export const SERVICES: ServiceInfo[] = [
  { name: 'core', urlSetting: 'CORE_URL', port: 3100 },
  { name: 'tenant', urlSetting: 'TENANT_URL', port: 3101 },
  { name: 'identity', urlSetting: 'IDENTITY_URL', port: 3102 },
  { name: 'academic', urlSetting: 'ACADEMIC_URL', port: 3103 },
  { name: 'students', urlSetting: 'STUDENTS_URL', port: 3104 },
  { name: 'evaluation', urlSetting: 'EVALUATION_URL', port: 3106 },
  { name: 'files', urlSetting: 'FILES_URL', port: 3107 },
  { name: 'audit', urlSetting: 'AUDIT_URL', port: 3108 },
  { name: 'portal', urlSetting: 'PORTAL_URL', port: 3109 },
];

/**
 * Services planned but not moved out of "core" yet (ADR-0040, migration order). Calls to them go
 * to core, which still has their code. Emptied step by step; core goes when it is empty.
 */
const STILL_IN_CORE: ServiceName[] = ['attendance'];

/** The address of a service, from its setting, else localhost and its port. */
export function serviceUrl(name: ServiceName): string {
  if (STILL_IN_CORE.includes(name)) return serviceUrl('core');
  const info = SERVICES.find((s) => s.name === name);
  if (!info) throw new Error(`Unknown service "${name}"`);
  return (process.env[info.urlSetting] ?? `http://localhost:${info.port}`).replace(/\/$/, '');
}

/** The port a service listens on: the one in its address setting (CORE_URL=http://core:3100). */
export function servicePort(name: ServiceName): number {
  const url = new URL(serviceUrl(name));
  return Number(url.port || (url.protocol === 'https:' ? 443 : 80));
}

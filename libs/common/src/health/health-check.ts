/**
 * Is this service well? Its database answers "select 1" (a service without a database, like the
 * Portal, is well when it runs).
 */
export interface HealthDatabase {
  $queryRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
}

export class HealthCheck {
  constructor(private readonly db: HealthDatabase | null) {}

  async run(): Promise<{ status: 'ok' | 'down'; database: 'ok' | 'down' | 'none' }> {
    if (!this.db) return { status: 'ok', database: 'none' };
    try {
      await this.db.$queryRaw`select 1`;
      return { status: 'ok', database: 'ok' };
    } catch {
      return { status: 'down', database: 'down' };
    }
  }
}

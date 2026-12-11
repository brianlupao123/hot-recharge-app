import { readConfig } from '../config';

class PostgresService {
  // Compatibility for callers probing for an optional standalone SQL connection.
  // The configured ledger store owns its own pool and lifecycle.
  get isConnected() { return false; }

  async query(_text: string): Promise<null> {
    if (readConfig().storeDriver === 'postgres') throw new Error('Use the configured ledger repository.');
    return null;
  }
}

export const postgresService = new PostgresService();

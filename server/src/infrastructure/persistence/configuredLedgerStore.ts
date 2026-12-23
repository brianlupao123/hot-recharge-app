import { resolve } from 'node:path';
import type { Config } from '../../config';
import { AtomicJsonLedgerStore } from './atomicJsonLedgerStore';
import type { LedgerState } from './ledgerStore';
import { PostgresLedgerStore } from './postgresLedgerStore';

export function configuredLedgerStore(config: Config, seed: () => LedgerState) {
  if (config.storeDriver === 'postgres') return new PostgresLedgerStore(config, seed);
  return new AtomicJsonLedgerStore(
    config.ledgerPath || resolve(__dirname, '../../../data', config.production ? 'production_ledger.json' : 'hot_recharge_ledger.json'),
    seed,
    { allowDemoAliases: !config.restricted }
  );
}

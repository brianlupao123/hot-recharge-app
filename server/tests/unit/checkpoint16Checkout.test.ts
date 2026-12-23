import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as tick } from 'node:timers/promises';
import { PostgresCheckout } from '../../src/infrastructure/persistence/postgresCheckout';
import type { SqlClient } from '../../src/infrastructure/persistence/postgresLedgerStore';

test('a failed speculative connection cannot reject a later payment after the first received a warm client', async () => {
  const idle: SqlClient[] = [];
  let failCold!: (error: Error) => void;
  let attempts = 0, total = 0;
  let initialFailure!: (error: Error) => void;
  const queue = new PostgresCheckout({
    get idleCount() { return idle.length; },
    get totalCount() { return total; },
    connect: () => {
      if (idle.length) return Promise.resolve(idle.shift()!);
      attempts++;
      total++;
      return new Promise<SqlClient>((_, reject) => {
        if (attempts === 1) initialFailure = reject;
        else failCold = reject;
      });
    },
    end: async () => {}
  }, 8, 5000);
  const warm: SqlClient = { query: async () => ({ rows: [] }), release: () => {
    idle.push(warm);
    queue.available();
  } };
  const first = queue.connect();
  // The initial pool connection stalls while a connection returns to idle.
  total = 8;
  warm.release!();
  assert.equal(await first, warm);
  await tick();
  const second = queue.connect().then(c => c, () => undefined);
  initialFailure(new Error('initial handshake timed out'));
  await tick();
  warm.release!();
  assert.equal(await second, warm);
  assert.equal(attempts, 1);
  assert.equal(queue.metrics.failures, 0);
  await queue.close();
});

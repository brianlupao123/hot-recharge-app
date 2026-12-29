import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readConfig } from '../../src/config';
import { authenticate } from '../../src/middleware/authenticate';
import { generateToken } from '../../src/modules/auth/service';
import { PostgresCheckout } from '../../src/infrastructure/persistence/postgresCheckout';
import type { SqlClient, SqlPool } from '../../src/infrastructure/persistence/postgresLedgerStore';
import { createDatabaseService } from '../../src/services/database';

test('PostgresCheckout wakes queued waiters immediately when a discarded client is asynchronously removed', async () => {
  const events = new EventEmitter();
  let totalCount = 0;
  let idleCount = 0;
  let created = 0;

  const pool: SqlPool = {
    options: { max: 1, connectionTimeoutMillis: 250 },
    get totalCount() { return totalCount; },
    get idleCount() { return idleCount; },
    on: (event, listener) => events.on(event, listener),
    off: (event, listener) => events.off(event, listener),
    async connect(): Promise<SqlClient> {
      created += 1;
      totalCount += 1;
      const client: SqlClient = {
        query: async () => ({ rows: [] }),
        release(err?: Error) {
          if (err) {
            // Simulate pg-pool's asynchronous removal after a broken-client discard.
            setTimeout(() => {
              totalCount -= 1;
              events.emit('remove', client);
            }, 10);
          } else {
            idleCount += 1;
          }
        }
      };
      return client;
    },
    async end() {}
  };

  const checkout = new PostgresCheckout(pool, 1, 250);
  try {
    const first = await checkout.connect();
    const waiter = checkout.connect();
    // Synchronous available() right after async discard sees totalCount === max (1);
    // the waiter must still wake via pool 'remove' well before the 250 ms timeout.
    first.release?.(new Error('Simulated broken socket'));
    checkout.available();
    const replacement = await waiter;
    assert.ok(replacement);
    assert.equal(created, 2);
    assert.equal(checkout.metrics.failures, 0);
  } finally {
    await checkout.close();
  }
});

test('disabled accounts are immediately rejected on both valid JWT requests and new login attempts', async t => {
  const root = await mkdtemp(join(tmpdir(), 'hot-disabled-acct-'));
  const file = join(root, 'ledger.json');
  const secret = 'disabled-account-test-secret-32bytes';
  const db = createDatabaseService(readConfig({
    STORE_DRIVER: 'json',
    LEDGER_PATH: file,
    NODE_ENV: 'test',
    JWT_SECRET: secret
  }));
  t.after(async () => {
    await db.store.close();
    await rm(root, { recursive: true, force: true });
  });

  const user = await db.registerUser('Disabled Probe', '0772009988', 'disabled@example.invalid', '2468');
  const token = generateToken(user.id, secret, 900);

  // Confirm active account succeeds before deactivation.
  const activeLogin = await db.attemptLogin(user.phone, '2468', '127.0.0.1');
  assert.equal(activeLogin.user?.id, user.id);

  // Mark the persisted account disabled on disk and reload store so both existing JWT and fresh login fail closed.
  await db.store.close();
  const persisted = JSON.parse(await readFile(file, 'utf8'));
  const target = persisted.users.find((item: { id: string }) => item.id === user.id);
  assert.ok(target);
  target.disabledAt = new Date().toISOString();
  await writeFile(file, JSON.stringify(persisted, null, 2), 'utf8');

  const reloaded = createDatabaseService(readConfig({
    STORE_DRIVER: 'json',
    LEDGER_PATH: file,
    NODE_ENV: 'test',
    JWT_SECRET: secret
  }));
  t.after(async () => {
    await reloaded.store.close();
  });

  const blockedLogin = await reloaded.attemptLogin(user.phone, '2468', '127.0.0.1');
  assert.equal(blockedLogin.user, null);

  const middleware = authenticate(reloaded, secret, 900);
  const req: any = {
    get: (name: string) => (name.toLowerCase() === 'authorization' ? `Bearer ${token}` : undefined)
  };
  let caught: unknown;
  await new Promise<void>(resolve => {
    middleware(req, {} as any, (err?: unknown) => {
      caught = err;
      resolve();
    });
  });
  assert.ok(caught && typeof caught === 'object' && (caught as { status?: number }).status === 401);
  assert.equal(req.user, undefined);
});

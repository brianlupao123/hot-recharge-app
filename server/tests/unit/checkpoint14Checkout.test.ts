import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as tick } from 'node:timers/promises';
import { LedgerCheckoutError } from '../../src/infrastructure/persistence/ledgerStore';
import { PostgresCheckout } from '../../src/infrastructure/persistence/postgresCheckout';
import type { SqlClient } from '../../src/infrastructure/persistence/postgresLedgerStore';

function fixture(timeoutMs = 5000) {
  const opening: Array<(c: SqlClient) => void> = [];
  const idle: SqlClient[] = [];
  const pool = {
    get idleCount() { return idle.length; },
    connect: () => idle.length ? Promise.resolve(idle.shift()!) : new Promise<SqlClient>(r => opening.push(r)),
    end: async () => {}
  };
  const queue = new PostgresCheckout(pool, 8, timeoutMs);
  const client: SqlClient = { query: async () => ({ rows: [] }), release: () => { idle.push(client); queue.available(); } };
  return { queue, client, opening, idle };
}

test('CP14 a returning warm client serves waiting requests FIFO during slow handshakes', async () => {
  const { queue, client, opening } = fixture();
  const seen: number[] = [];
  const requests = Array.from({ length: 8 }, (_, i) => queue.connect().then(c => {
    seen.push(i);
    assert.equal(c, client);
    c.release!();
  }));
  assert.equal(opening.length, 2);
  client.release!();
  await Promise.all(requests);
  assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(queue.metrics, { waiting: 0, peak: 8, failures: 0 });
  let released = 0;
  for (const accept of opening) accept({ ...client, release: () => released++ });
  await queue.close();
  assert.equal(released, 2);
});

test('CP14 rejected certificates remain distinguishable without exposing raw connection errors', async () => {
  const queue = new PostgresCheckout({
    connect: async () => { throw Object.assign(new Error('private test endpoint'), { code: 'DEPTH_ZERO_SELF_SIGNED_CERT' }); },
    end: async () => {}
  }, 8, 5000);
  await assert.rejects(queue.connect(), (error: unknown) => {
    assert.ok(error instanceof LedgerCheckoutError && error.certificateFailure);
    assert.match(error.message, /certificate/);
    assert.doesNotMatch(error.message, /private test endpoint/);
    return true;
  });
  await queue.close();
});

test('CP14 an expired checkout never executes work on a late connection', async () => {
  const { queue, client, opening, idle } = fixture(10);
  const pending = queue.connect();
  await assert.rejects(pending, LedgerCheckoutError);
  opening[0](client);
  await tick();
  assert.deepEqual(idle, [client]);
  assert.equal(queue.metrics.failures, 1);
  assert.equal(queue.waiting, 0);
  await queue.close();
});

test('CP14 shutdown rejects queued checkouts and drains unfinished connections', async () => {
  const { queue, client, opening, idle } = fixture();
  const pending = queue.connect();
  const done = queue.close();
  await assert.rejects(pending, LedgerCheckoutError);
  await assert.rejects(queue.connect(), LedgerCheckoutError);
  opening[0](client);
  await done;
  assert.deepEqual(idle, [client]);
});

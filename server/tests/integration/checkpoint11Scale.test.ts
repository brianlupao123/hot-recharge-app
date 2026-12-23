import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../../src/app';
import { readConfig } from '../../src/config';
import { generateToken } from '../../src/modules/auth/service';
import { createDatabaseService } from '../../src/services/database';
import { startHttp } from '../helpers/http';
import { startTempPostgres } from '../helpers/tempPostgres';
import type { DbAuditLog } from '../../src/domain/entities/ledger';

test('Checkpoint 11 shared ledger under concurrent signed-in traffic', async t => {
  const pg = await startTempPostgres('hot_scale11');
  assert.ok(pg, 'A disposable PostgreSQL database is required');
  const secret = 'test-session-checkpoint-eleven';
  const config = { ...readConfig({ NODE_ENV: 'test', STORE_DRIVER: 'postgres', DATABASE_URL: pg.url,
    JWT_SECRET: secret, HOT_RECHARGE_BASE_URL: 'https://127.0.0.1:1/' }), restricted: true };
  const db = createDatabaseService(config);
  const peer = createDatabaseService(config);
  const a = await startHttp(createApp({ config, database: db }));
  const b = await startHttp(createApp({ config, database: peer }));
  t.after(async () => {
    await Promise.all([a.close(), b.close()]);
    await pg.close();
  });
  const people: { id: string; usd: number; headers: { Authorization: string } }[] = [];
  for (let i = 0; i < 4; i++) {
    const user = await db.registerUser('Fixture', '077000110' + i, 'scale' + i + '@example.invalid', '246810');
    await db.depositUserBalance(user.id, i + 1, 'USD');
    people.push({ id: user.id, usd: user.walletBalanceUsd + i + 1,
      headers: { Authorization: 'Bearer ' + generateToken(user.id, secret, 900) } });
  }
  const [first, other] = people;
  const path = '/api/v3/account/balance';
  await t.test('concurrent wallets stay scoped and the next GET sees a committed balance', async () => {
    const results = await Promise.all(people.map(u => a.request(path, undefined, u.headers)));
    results.forEach((r, i) => {
      assert.equal(r.status, 200);
      assert.equal(r.data.accounts[2].balance, people[i].usd);
    });
    await peer.depositUserBalance(first.id, 7, 'USD');
    const read = await a.request(path, undefined, first.headers);
    assert.equal(read.data.accounts[2].balance, first.usd + 7);
    for (const token of [generateToken(first.id, secret, 901), generateToken('missing', secret, 900)]) {
      assert.equal((await b.request(path, undefined, { Authorization: 'Bearer ' + token })).status, 401);
    }
  });

  await t.test('a phone-like UUID is replaced before responding and the matching audit is already committed', async () => {
    const unsafeId = '71f39e60-4963-4409-afca-a0770001100d';
    const result = await a.request(path, undefined, { ...first.headers, 'X-Correlation-Id': unsafeId });
    const id = result.headers.get('x-correlation-id');
    assert.equal(result.status, 200);
    assert.ok(id && id !== unsafeId && !id.includes('*'));
    const rows = await peer.getAuditLogs(100);
    assert.equal(rows.filter(row => row.correlationId === id && row.statusCode === 200).length, 1);
    assert.ok(!JSON.stringify(rows).includes(unsafeId));
  });

  await t.test('a failed audit blocks the wallet response and a later read still succeeds', async () => {
    const log = db.logAudit;
    let attempts = 0;
    db.logAudit = async () => { attempts++; throw new Error('Offline audit sink'); };
    try {
      const result = await a.request(path, undefined, first.headers);
      assert.equal(result.status, 503);
      assert.equal(result.headers.get('retry-after'), '5');
      assert.equal(result.data.code, 'AUDIT_UNAVAILABLE');
      assert.equal(result.data.accounts, undefined);
      assert.equal(attempts, 1);
    } finally { db.logAudit = log; }
    const next = await a.request(path, undefined, first.headers);
    assert.equal(next.status, 200);
    assert.equal(next.data.accounts[2].balance, first.usd + 7);
  });

  await t.test('one window per subject across gateways including concurrent repeats and exact expiry', async () => {
    const key = 'global:user:' + other.id;
    const at = Date.now() + 120000;
    const admit = (i: number, time = at) => (i % 2 ? db : peer).consumeRateLimit(key, 7, 60000, time, other.id);
    const group = await Promise.all(Array.from({ length: 24 }, (_, i) => admit(i)));
    assert.equal(group.filter(row => row.allowed).length, 7);
    assert.deepEqual(group.map(row => row.count).sort((x,y) => x-y), Array.from({ length: 24 }, (_, i) => i + 1));
    assert.ok(group.every(row => row.sessionUser?.id === other.id));
    assert.equal((await admit(1, at + 59999)).allowed, false);
    assert.equal((await admit(0, at + 60000)).count, 1);
  });

  await t.test('inclusive time range, mixed currencies and an empty customer agree across the entire report', async () => {
    const date = '2026-11-20';
    const stamp = date + 'T10:00:00.000Z';
    for (let i = 0; i < 6; i++) {
      const ref = 'TEST-METRIC-' + i;
      await db.saveTransaction({ id: ref, userId: i === 5 ? other.id : first.id, reference: ref,
        agentReference: ref, productId: i === 1 ? 100 : 41, productName: 'Test', target: '0000000000',
        currency: i === 1 ? 'ZiG' : 'USD', amount: 2, accountTypeId: i === 1 ? 1 : 4, kwh: 25.5,
        status: i === 2 ? 'PENDING' : i === 3 ? 'FAILED' : 'SUCCESS',
        receiptNumber: ref, timestamp: i === 4 ? date + 'T10:00:00.001Z' : stamp, vatAmount: 0, vatRate: 0 });
    }
    const report = await peer.getUserAgentMetrics(first.id, date, stamp, stamp);
    assert.deepEqual([report.transactionCount, report.totalSettledCount, report.pendingCount, report.failedCount],
      [4, 2, 1, 1]);
    assert.equal(report.settledUsd, 2);
    assert.equal(report.settledZig, 2);
    assert.equal(report.monthlySavingsLifeline, 1.06);
    assert.equal(report.topMeter, '0000000000');
    assert.equal(report.byCategory.length, 2);
    const empty = await db.getUserAgentMetrics(people[3].id, date);
    assert.equal(empty.transactionCount, 0);
    assert.deepEqual(empty.byCategory, []);
    assert.equal(empty.topMeter, 'No settled meter purchases');
  });

  await t.test('Checkpoint 12 prepared statements keep data fresh and isolate all query shapes', async () => {
    assert.equal(config.preparedLedgerQueries, false);
    const prepared = createDatabaseService({ ...config, preparedLedgerQueries: true });
    const pgApp = await startHttp(createApp({ config, database: prepared }));
    try {
      const at = Date.now() + 600000;
      const admit = (id: string, time: number) =>
        prepared.consumeRateLimit('global:user:' + id, 2, 60000, time, id);
      const third = people[2];
      assert.equal((await admit(third.id, at)).count, 1);
      const [second, different] = await Promise.all([admit(third.id, at), admit(people[3].id, at)]);
      assert.equal(second.count, 2);
      assert.equal(different.count, 1);
      assert.equal(different.sessionUser?.id, people[3].id);
      assert.equal((await admit(third.id, at + 59999)).allowed, false);
      assert.equal((await admit(third.id, at + 60000)).count, 1);
      for (let i = 0; i < 8; i++) {
        for (const subject of [first, other]) {
          const date = '2026-11-20', timestamp = date + 'T10:00:00.000Z';
          for (const [from, to] of [[undefined, undefined], [timestamp, undefined], [undefined, timestamp], [timestamp, timestamp]]) {
            assert.deepEqual(await prepared.getUserAgentMetrics(subject.id, date, from, to),
              await peer.getUserAgentMetrics(subject.id, date, from, to));
          }
          assert.deepEqual(await prepared.getTransactions(i+1, subject.id, { offset: i%2 }),
            await peer.getTransactions(i+1, subject.id, { offset: i%2 }));
        }
      }
      const before = await pgApp.request(path, undefined, third.headers);
      assert.equal(before.data.accounts[2].balance, third.usd);
      await peer.depositUserBalance(third.id, 1, 'USD');
      const reads = await Promise.all([third, people[3]].map(person => pgApp.request(path, undefined, person.headers)));
      assert.equal(reads[0].data.accounts[2].balance, third.usd + 1);
      assert.equal(reads[1].data.accounts[2].balance, people[3].usd);
      const audits = await peer.getAuditLogs(100);
      for (const r of [before, ...reads]) {
        assert.equal(audits.filter(x => x.correlationId === r.headers.get('x-correlation-id')).length, 1);
      }
      for (const purchasesPaused of [false, true]) {
        await peer.setSystemControls({ purchasesPaused });
        assert.equal((await prepared.getSystemControls()).purchasesPaused, purchasesPaused);
      }
    } finally { await pgApp.close(); }
  });

  await t.test('audit retry after an ambiguous commit and graceful close persist every ID exactly once', async () => {
    const writer = createDatabaseService(config);
    const store = writer.store as unknown as { writeAuditGroup(rows: DbAuditLog[]): Promise<void[]> };
    const save = store.writeAuditGroup.bind(store);
    let interrupted = false;
    store.writeAuditGroup = async rows => {
      const output = await save(rows);
      if (!interrupted) {
        interrupted = true;
        throw new Error('Synthetic lost commit response');
      }
      return output;
    };
    const writes = Array.from({ length: 145 }, (_, i) => writer.logAudit({
      id: 'AUD-CP11-' + i, correlationId: 'CORR-' + i, timestamp: new Date().toISOString(),
      method: 'GET', endpoint: '/test', durationMs: 1, statusCode: 200
    }));
    await Promise.all([writer.store.close(), ...writes]);
    assert.ok(interrupted);
    const rows = (await peer.getAuditLogs(300)).filter(log => log.id.startsWith('AUD-CP11-'));
    assert.equal(rows.length, 145);
    assert.equal(new Set(rows.map(row => row.correlationId)).size, 145);
  });

  await t.test('backlogged reads stop before dispatch and recover when pressure clears', async () => {
    const store = db.store as unknown as { admitReads(rows: unknown[]): Promise<unknown[]> };
    const admit = store.admitReads;
    let resume!: () => void;
    const stalled = new Promise<void>(resolve => { resume = resolve; });
    store.admitReads = async rows => {
      await stalled;
      return rows.map(() => ({ allowed: false, count: 1, retryAfterSeconds: 1 }));
    };
    // Two groups in flight and 512 distinct subjects waiting behind them.
    const work = Promise.all(Array.from({ length: 640 }, (_, i) =>
      db.consumeRateLimit('global:user:queue-' + i, 10, 60000, Date.now(), 'queue-' + i)));
    try {
      const blocked = await a.request(path, undefined, first.headers);
      assert.equal(blocked.status, 503);
      assert.equal(blocked.data.phase, 'PRE_DISPATCH');
      assert.equal(blocked.headers.get('retry-after'), '5');
      const metrics = await db.getOperationalMetrics();
      assert.equal(metrics.instanceQueues?.waitingReads, 512);
      assert.equal(metrics.instanceQueues?.rejectedReads, 1);
      assert.ok(metrics.alerts.some(item => item.code === 'LEDGER_READ_PRESSURE'));
    } finally {
      resume();
      await work;
      store.admitReads = admit;
    }
    assert.equal((await a.request(path, undefined, first.headers)).status, 200);
  });

  await t.test('failed audit retry raises an operator alert and leaves the wallet unchanged', async () => {
    const writer = createDatabaseService(config);
    try {
      const internals = writer.store as unknown as { writeAuditGroup(rows: DbAuditLog[]): Promise<void[]> };
      let attempts = 0;
      internals.writeAuditGroup = async () => {
        attempts++;
        throw new Error('Unavailable');
      };
      await assert.rejects(writer.logAudit({ id: 'LOST-AUDIT', timestamp: new Date().toISOString(),
        endpoint: '/test', method: 'GET', durationMs: 1, statusCode: 200 }), /Unavailable/);
      const metrics = await writer.getOperationalMetrics();
      assert.equal(attempts, 2);
      assert.equal(metrics.instanceQueues?.auditRetries, 1);
      assert.equal(metrics.instanceQueues?.auditFailures, 1);
      assert.ok(metrics.alerts.some(item => item.code === 'AUDIT_WRITE_FAILURE' && item.severity === 'CRITICAL'));
      assert.equal((await peer.getUserById(first.id))?.walletBalanceUsd, first.usd + 7);
    } finally { await writer.store.close(); }
  });
});

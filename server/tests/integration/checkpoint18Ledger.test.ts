import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { convertLegacyJson } from '../../src/infrastructure/persistence/convertLegacyJson';
import { ledgerSeed } from '../../src/infrastructure/persistence/ledgerSeed';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { readConfig } from '../../src/config';
import { hashPin } from '../../src/infrastructure/security/pinCrypto';
import { createDatabaseService } from '../../src/services/database';
import { startTempPostgres } from '../helpers/tempPostgres';

const { populate, verifyLedger } = require('../../../scripts/locked-capacity/fixture.cjs');
const migration = (file: string) => readFile(resolve(__dirname, '../../migrations', file + '.sql'), 'utf8');
for (const driver of ['json','postgres'] as const) {
  test(`CP18 [${driver}] posting integrity and replay`, async t => {
    const pg = driver === 'postgres' ? await startTempPostgres('cp18_integrity') : undefined;
    assert.ok(pg || driver === 'json');
    const root = await mkdtemp(join(tmpdir(), 'cp18-integrity-'));
    const file = join(root, 'ledger.json');
    const config = { ...readConfig({ NODE_ENV: 'test', STORE_DRIVER: driver, DATABASE_URL: pg?.url,
      HOT_RECHARGE_BASE_URL: 'https://127.0.0.1:1/', HOT_RECHARGE_API_TOKEN: 'synthetic-only',
      JWT_SECRET: 'cp18-synthetic-only', LEDGER_PATH: file, HOT_PILOT_ENABLED: 'false',
      PG_PREPARED_LEDGER_QUERIES: 'true' }), restricted: true };
    const db = createDatabaseService(config);
    const peer = createDatabaseService(config);
    const client = pg && new (require('pg').Client)({connectionString: pg.url});
    t.after(async () => {
      try { await Promise.all([db.store.close(), peer.store.close(), client?.end()]); }
      finally { await pg?.close(); await rm(root, { recursive: true, force: true }); }
    });
    await client?.connect();
    await db.setSystemControls({ purchasesPaused: true });
    const u = await db.registerUser('Local', '0000000018', 'cp18@example.invalid', '187654');
    const commit = (store = db, delta = 1) => store.commitIdempotency('cp18', u.id, 'same', Date.now()+60000,
      { success: true }, { balanceAdjustment: { userId: u.id, delta, currency: 'USD' } });
    await t.test('two stores, concurrent retries, conflicting amount and restart credit exactly once', async () => {
      await Promise.all(Array.from({length:8}, (_,i) => commit(i%2 ? db : peer)));
      await assert.rejects(commit(peer,2), /Conflicting/);
      const reopened = createDatabaseService(config);
      try {
        await commit(reopened);
        assert.equal((await reopened.getUserById(u.id))!.walletBalanceUsd, 1);
        const check = await reopened.verifyLedgerJournal();
        assert.equal(check.journalEntries, 1);
        assert.equal(check.postingCount, 2);
        assert.equal(check.discrepancyCount, 0);
      } finally { await reopened.store.close(); }
    });
    await db.depositUserBalance(u.id, 3, 'USD');
    await db.deductUserBalance(u.id, 1, 'USD');
    const at = new Date().toISOString();
    const debit = (ref: string) => db.debitWalletAndCreateOrder({
      claim: {key:'recharge:'+ref,owner:u.id,hash:ref,expiresAt:Date.now()+60000},
      order:{orderId:'ORD-'+ref,agentReference:ref,userId:u.id,purpose:'recharge',paymentMethod:'Wallet',
        amount:1,currency:'USD',accountTypeId:3,status:'WALLET_DEBITED',walletDebited:true,walletRefunded:false,
        createdAt:at,updatedAt:at,productId:100,target:u.phone}
    });
    if (!client) {
      const source = await readFile(file,'utf8');
      const damaged: Record<string,(state:any)=>void> = {
        'wrong journal type': s => {s.ledgerEntries = {};},
        'missing journal': s => {delete s.ledgerEntries;},
        'missing offset': s => {s.ledgerOffsets.pop();},
        'unbalanced posting': s => {s.ledgerOffsets[0].deltaCents++;},
        'incorrect running balance': s => {s.ledgerEntries[1].balanceAfterCents++;},
        'bad wallet mirror': s => {s.users[0].walletBalanceUsd = 900;},
        'missing stock': s => {s.users[0].stockBalances.splice(1,1);},
        'duplicate event': s => {s.ledgerEntries[1].entryId = s.ledgerEntries[0].entryId;},
      };
      for (const [label, edit] of Object.entries(damaged)) {
        await t.test(label + ' fails closed without rewriting the file', async () => {
          const copy = JSON.parse(source);
          edit(copy);
          const path = join(root,label+'.json');
          const bytes = JSON.stringify(copy);
          await writeFile(path,bytes);
          const other = createDatabaseService({...config,ledgerPath:path});
          try {
            await assert.rejects(other.checkReadiness(), /journal|offset/i);
            await assert.rejects(other.depositUserBalance(u.id,1,'USD'));
            assert.equal(await readFile(path,'utf8'),bytes);
          } finally { await other.store.close(); }
        });
      }
      await t.test('upgrade CP17 movements in order with the original history intact', async () => {
        const legacy = JSON.parse(source);
        delete legacy.journalVersion;
        delete legacy.ledgerOffsets;
        const path = join(root,'legacy.json');
        await writeFile(path,JSON.stringify(legacy));
        const other = createDatabaseService({...config,ledgerPath:path});
        try {
          await other.setSystemControls({purchasesPaused:true});
          const upgraded = JSON.parse(await readFile(path,'utf8'));
          assert.deepEqual(upgraded.ledgerEntries,legacy.ledgerEntries);
          assert.equal(upgraded.ledgerOffsets.length,3);
        } finally { await other.store.close(); }
      });
      await t.test('offsetting missing debit and refund stay visible to the release gate', async () => {
        await db.upsertPaymentOrder({orderId:'prior',agentReference:'prior',userId:u.id,purpose:'recharge',
          paymentMethod:'Wallet',amount:1,currency:'USD',accountTypeId:3,status:'REFUNDED',
          walletDebited:true,walletRefunded:true,createdAt:at,updatedAt:at});
        assert.equal((await db.verifyLedgerJournal()).discrepancyCount,1);
        await assert.rejects(db.setSystemControls({purchasesPaused:false,pilotRelease:'test-only'}));
        assert.equal((await db.getSystemControls()).purchasesPaused,true);
      });
      return;
    }
    const journal = async () => {
      const result = await client.query(await readFile(resolve(__dirname,'../../ops/pilot-readiness.sql'),'utf8'));
      const reports = result.filter((r:any) => r.command === 'SELECT');
      assert.equal(reports.length,5);
      return Number(reports[2].rows[0].journal_discrepancies);
    };
    await t.test('missing zero account fails both audits and prevents release', async () => {
      await client.query('DELETE FROM hot_ledger.stock_accounts WHERE user_id=$1 AND account_type_id=2',[u.id]);
      assert.equal((await db.verifyLedgerJournal()).discrepancyCount,1);
      assert.equal(await journal(),1);
      await assert.rejects(db.setSystemControls({purchasesPaused:false,pilotRelease:'test-only'}));
      assert.equal((await db.getSystemControls()).purchasesPaused,true);
      await client.query("INSERT INTO hot_ledger.stock_accounts VALUES ($1,2,'ZiG',0)",[u.id]);
      assert.equal(await journal(),0);
    });
    await t.test('a concurrent writer blocks a stale release decision', async () => {
      await client.query('BEGIN');
      try {
        await client.query('UPDATE hot_ledger.stock_accounts SET balance_cents=balance_cents+1 WHERE user_id=$1',[u.id]);
        await assert.rejects(db.setSystemControls({purchasesPaused:false,pilotRelease:'test-only'}));
      } finally { await client.query('ROLLBACK'); }
      assert.equal((await db.getSystemControls()).purchasesPaused,true);
    });
    await t.test('a suppressed offset rolls back the debit, order and claim', async () => {
      await client.query(`CREATE FUNCTION hot_ledger.skip_offset() RETURNS trigger LANGUAGE plpgsql AS
        $$ BEGIN RETURN NULL; END $$;
        CREATE TRIGGER no_offset BEFORE INSERT ON hot_ledger.ledger_offsets FOR EACH ROW EXECUTE FUNCTION hot_ledger.skip_offset()`);
      try { await assert.rejects(debit('skip'), /Missing offset/); }
      finally { await client.query('DROP TRIGGER no_offset ON hot_ledger.ledger_offsets'); }
      assert.equal(await db.getPaymentOrder('ORD-skip') == null,true);
      assert.equal(await db.store.hasIdempotencyKey('recharge:skip'),false);
      assert.equal((await db.getUserById(u.id))!.walletBalanceUsd,3);
    });
    await t.test('rollback retains paired history and re-upgrade scrubs legacy PIN copies', async () => {
      const before = await db.getLedgerEntries(u.id);
      await client.query(await migration('007_unlogged_quotas_and_ledger_journal.down'));
      await assert.rejects(client.query(await migration('008_balanced_ledger.down')), /Populated financial journal/);
      await client.query(`UPDATE hot_ledger.users SET data=data||jsonb_build_object(
        'pinHash',pin_hash,'salt',pin_salt,'pinIterations',pin_iterations)`);
      // The safe application downgrade deliberately preserves CP18 objects. Remove only
      // those objects in this disposable database to model a pre-008 schema for backfill.
      await client.query(`DROP FUNCTION hot_ledger.journal_issues();
        DROP VIEW hot_ledger.ledger_postings;
        DROP TRIGGER post_offset ON hot_ledger.ledger_entries;
        DROP FUNCTION hot_ledger.post_offset();
        DROP TABLE hot_ledger.ledger_offsets;
        DROP FUNCTION hot_ledger.counter_account(text)`);
      await client.query('DROP TRIGGER ledger_entry_immutable ON hot_ledger.ledger_entries');
      await client.query(`UPDATE hot_ledger.ledger_entries SET created_at = CASE
        WHEN delta_cents < 0 THEN '2001-01-03T00:00:00Z'::timestamptz
        WHEN delta_cents = 300 THEN '2001-01-02T00:00:00Z'::timestamptz
        ELSE '2001-01-01T00:00:00Z'::timestamptz END
        WHERE user_id=$1`, [u.id]);
      await client.query(await migration('007_unlogged_quotas_and_ledger_journal'));
      await client.query(await migration('008_balanced_ledger'));
      const expected = [...before].sort((a,b)=>a.entryId.localeCompare(b.entryId));
      const actual = (await db.getLedgerEntries(u.id)).sort((a,b)=>a.entryId.localeCompare(b.entryId));
      assert.deepEqual(actual,expected);
      assert.deepEqual((await client.query(`SELECT e.balance_after_cents FROM hot_ledger.ledger_entries e
        JOIN hot_ledger.ledger_offsets o USING(entry_id) WHERE e.user_id=$1 ORDER BY o.posting_no`,[u.id]))
        .rows.map((r:any)=>Number(r.balance_after_cents)),[100,400,300]);
      assert.ok(await db.authenticateUser(u.phone,'187654'));
      assert.equal((await client.query(`SELECT count(*)::int AS count FROM hot_ledger.users
        WHERE data ?| ARRAY['pinHash','salt','pinIterations']`)).rows[0].count,0);
      const pairs = await client.query(`SELECT entry_id FROM hot_ledger.ledger_postings
        GROUP BY entry_id,currency HAVING sum(delta_cents) <> 0 OR count(*) <> 2`);
      assert.equal(pairs.rowCount,0);
      assert.equal((await db.verifyLedgerJournal()).postingCount,6);
    });
    await t.test('offsetting missing debit and refund fail SQL readiness and release', async () => {
      await db.upsertPaymentOrder({orderId:'prior',agentReference:'prior',userId:u.id,purpose:'recharge',
        paymentMethod:'Wallet',amount:1,currency:'USD',accountTypeId:3,status:'REFUNDED',
        walletDebited:true,walletRefunded:true,createdAt:at,updatedAt:at});
      assert.equal((await db.verifyLedgerJournal()).discrepancyCount,1);
      assert.equal(await journal(),1);
      await assert.rejects(db.setSystemControls({purchasesPaused:false,pilotRelease:'test-only'}));
      assert.equal((await db.getSystemControls()).purchasesPaused,true);
    });
  });
}

test('CP18 capacity loader seeds journal pairs and its verifier rejects drift', async t => {
  const pg = await startTempPostgres('cp18_capacity');
  assert.ok(pg);
  const client = new (require('pg').Client)({connectionString:pg.url});
  const db = createDatabaseService({...readConfig({NODE_ENV:'test',STORE_DRIVER:'postgres',DATABASE_URL:pg.url,
    HOT_PILOT_ENABLED:'false', JWT_SECRET:'cp18-synthetic-only'}),restricted:true});
  t.after(async () => {
    try { await Promise.all([db.store.close(), client.end()]); }
    finally { await pg.close(); }
  });
  await client.connect();
  await db.setSystemControls({purchasesPaused:true});
  await populate(client,100,hashPin,{active:10});
  await verifyLedger(client,100,10);
  assert.equal((await db.verifyLedgerJournal()).postingCount,200);
  await client.query("UPDATE hot_ledger.users SET data=data||'{\"walletBalanceUsd\":999}'::jsonb WHERE id='TEST-000001'");
  await assert.rejects(verifyLedger(client,100,10));
});

test('CP18 offline legacy conversion pins the input and never overwrites a snapshot', async () => {
  const root = await mkdtemp(join(tmpdir(), 'cp18-legacy-'));
  try {
    const file = join(root,'prior.json');
    const output = join(root,'review');
    const source = JSON.stringify(ledgerSeed(true));
    const digest = createHash('sha256').update(source).digest('hex');
    await writeFile(file,source);
    await assert.rejects(convertLegacyJson(file,output,'0'.repeat(64)), /digest/);
    const audit = await convertLegacyJson(file,output,digest);
    assert.equal(audit.discrepancyCount,0);
    assert.equal(audit.postingCount,4);
    const converted = JSON.parse(await readFile(join(output,'converted.json'),'utf8'));
    assert.equal(converted.systemControls.purchasesPaused,true);
    assert.equal(await readFile(file,'utf8'),source);
    await assert.rejects(convertLegacyJson(file,output,digest), /EEXIST/);
  } finally { await rm(root,{recursive:true,force:true}); }
});

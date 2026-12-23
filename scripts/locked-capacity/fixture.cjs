const assert = require('node:assert/strict');
const { randomInt } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { chmodSync, existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

async function certificates(pg, Client) {
  const dir = join(pg.rootDir, 'data');
  const exe = 'C:/Program Files/Git/usr/bin/openssl.exe';
  function issue(name) {
    const key = join(dir, name + '.key');
    const cert = join(dir, name + '.crt');
    execFileSync(existsSync(exe) ? exe : 'openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
      '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1', '-keyout', name + '.key', '-out', name + '.crt'
    ], { cwd: dir, windowsHide: true, stdio: 'pipe' });
    if (process.platform !== 'win32') chmodSync(key, 0o600);
    return { key, cert, ca: readFileSync(cert, 'utf8') };
  }
  const db = issue('server');
  const web = issue('web');
  const setup = new Client({ connectionString: pg.url });
  await setup.connect();
  try {
    await setup.query("ALTER SYSTEM SET ssl = 'on'");
    await setup.query('SELECT pg_reload_conf()');
    for (let i = 0; i < 100 && (await setup.query('SHOW ssl')).rows[0].ssl !== 'on'; i++) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal((await setup.query('SHOW ssl')).rows[0].ssl, 'on');
  } finally { await setup.end(); }
  return { db, web };
}

// Only the isolated, newly created cluster from run.cjs reaches this function.
async function populate(conn, users, hashPin, { active = users, progress = () => {} } = {}) {
  assert.ok(Number.isInteger(users) && users >= 1 && users <= 1_000_000);
  assert.ok(Number.isInteger(active) && active >= 1 && active <= users);
  assert.equal((await conn.query('SELECT count(*)::int AS n FROM hot_ledger.users')).rows[0].n, 0);
  const pin = String(randomInt(100000, 999999));
  const hash = hashPin(pin);
  // Keep transactions bounded and never truncate the seventh digit of an ID.
  for (let first = 1; first <= users; first += 25000) {
    const last = Math.min(first + 24999, users);
    await conn.query('BEGIN');
    try {
      await conn.query(`
    INSERT INTO hot_ledger.users (id,name,phone,email,pin_hash,pin_salt,pin_iterations,data)
    SELECT id,'Synthetic',phone,email,$2::text,$3::text,$4::int,
      jsonb_build_object('id',id,'name','Synthetic','phone',phone,'email',email,
        'accountType','Individuals','stockBalances',jsonb_build_array(0,0,g / 100.0,0),
        'walletBalanceUsd',g / 100.0,'walletBalanceZig',0,'createdAt',now())
    FROM (SELECT g, 'TEST-' || lpad(g::text,greatest(6,length(g::text)),'0') AS id,
      '000' || lpad(g::text,7,'0') AS phone, 'test' || g || '@example.invalid' AS email
      FROM generate_series($5::int,$1::int) g) t`, [last, hash.pinHash, hash.salt, hash.pinIterations, first]);
      await conn.query(`
    WITH created AS (
    INSERT INTO hot_ledger.stock_accounts (user_id,account_type_id,currency,balance_cents)
    SELECT 'TEST-' || lpad(g::text,greatest(6,length(g::text)),'0'),
      n,CASE WHEN n<3 THEN 'ZiG' ELSE 'USD' END, CASE WHEN n=3 THEN g ELSE 0 END
    FROM generate_series($1::int,$2::int) g CROSS JOIN generate_series(1,4) n
    RETURNING user_id,account_type_id,balance_cents,'JRN-OPEN-'||user_id||'-3' AS eid)
    INSERT INTO hot_ledger.ledger_entries
      (entry_id,user_id,account_type_id,currency,entry_type,delta_cents,balance_after_cents,reference,data)
    SELECT eid,user_id,3,'USD','OPENING_FLOAT',balance_cents,balance_cents,'CAPACITY',
      jsonb_build_object('entryId',eid,'userId',user_id,'accountTypeId',3,'currency','USD',
        'entryType','OPENING_FLOAT','deltaCents',balance_cents,'balanceAfterCents',balance_cents,
        'reference','CAPACITY','createdAt',now())
    FROM created WHERE account_type_id=3`, [first, last]);
      await conn.query('COMMIT');
    } catch (error) {
      await conn.query('ROLLBACK');
      throw error;
    }
    await progress(last);
  }
  // Only the active cohort has prior purchase history.
  for (let first = users - active + 1; first <= users; first += 1000) {
    await conn.query(`
      INSERT INTO hot_ledger.transactions
      (id,user_id,reference,agent_reference,product_id,timestamp,amount_cents,currency,
       account_type_id,status,vat_rate,vat_cents,data)
      SELECT ref,uid,ref,ref,100,stamp,200,'USD',3,'SUCCESS',0.15,26,
        jsonb_build_object('id',ref,'userId',uid,'reference',ref,'agentReference',ref,
          'productId',100,'productName','Test Airtime','target','0000000000','amount',2,
          'currency','USD','accountTypeId',3,'status','SUCCESS','timestamp',stamp)
      FROM (SELECT 'TEST-' || lpad(g::text,greatest(6,length(g::text)),'0') AS uid, 'HIST-' || g || '-' || i AS ref,
        now() - i * interval '1 day' AS stamp
        FROM generate_series($1::int,$2::int) g CROSS JOIN generate_series(1,10) i) t`,
    [first, Math.min(users, first + 999)]);
  }
  await conn.query('ANALYZE hot_ledger.users; ANALYZE hot_ledger.stock_accounts; ANALYZE hot_ledger.transactions');
  return pin;
}

async function verifyLedger(conn, users, active = users) {
  const { rows: [state] } = await conn.query(`
    SELECT (SELECT count(*)::int FROM hot_ledger.users) AS users,
      (SELECT count(*)::int FROM hot_ledger.transactions) AS history,
      (SELECT count(*)::int FROM hot_ledger.payment_orders) AS orders,
      (SELECT count(*)::int FROM hot_ledger.provider_events) AS events,
      (SELECT count(*)::int FROM hot_ledger.reservations) AS reservations,
      (SELECT count(*)::int FROM hot_ledger.stock_accounts) AS accounts,
      (SELECT count(*)::int FROM hot_ledger.stock_accounts WHERE balance_cents <>
        CASE WHEN account_type_id = 3 THEN substring(user_id from 6)::int ELSE 0 END) AS changed,
      (SELECT purchases_paused FROM hot_ledger.system_controls WHERE singleton_id=1) AS paused,
      (SELECT meta ? 'pilotRelease' FROM hot_ledger.ledger_control WHERE singleton) AS released`);
  assert.deepEqual(state, { users, history: active * 10, accounts: users * 4,
    orders: 0, events: 0, reservations: 0, changed: 0, paused: true, released: false });
  const { rows: [journal] } = await conn.query(`
    SELECT (SELECT count(*)::int FROM hot_ledger.ledger_entries) AS openings,
      (SELECT count(*)::int FROM hot_ledger.ledger_offsets) AS offsets,
      (SELECT count(*)::int FROM hot_ledger.journal_issues()) AS issues`);
  assert.deepEqual(journal, { openings: users, offsets: users, issues: 0 });
  return state;
}
module.exports = { certificates, populate, verifyLedger };

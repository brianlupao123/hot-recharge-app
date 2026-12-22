const { test } = require('node:test');
const assert = require('node:assert/strict');
const { localOnly, signIns, localSoak, sustainedTrial, fixedMillionHold, localEndurance } = require('./resilience.cjs');
const { userId, measure, client } = require('./traffic.cjs');
const { populate } = require('./fixture.cjs');

test('the local million-user repeat needs five whole passing minutes at the same level', async () => {
  const attempts = [];
  const accepted = await fixedMillionHold(async (label, count, cycles) => {
    assert.equal(cycles, 12);
    attempts.push(count);
    return count !== 250 || label !== 'steady-4';
  }, 'steady');
  assert.equal(accepted, 100);
  assert.deepEqual(attempts, [250, 250, 250, 250, 100, 100, 100, 100, 100]);
  const restored = [];
  assert.equal(await fixedMillionHold(async (label, count) => {
    restored.push(count);
    return true;
  }, 'restored', accepted), 100);
  assert.deepEqual(restored, [100, 100, 100, 100, 100]);
  assert.equal(await fixedMillionHold(async () => false, 'steady'), 0);
  assert.equal(await fixedMillionHold(async label => label !== 'steady-5', 'steady'), 0);
});

test('local endurance requires twelve full minutes and retains every miss', async () => {
  const attempts = [];
  const result = await localEndurance(async (label, users, cycles) => {
    assert.equal(users, 25);
    assert.equal(cycles, 12);
    attempts.push(label);
    return !['endurance-1', 'endurance-11'].includes(label);
  });
  assert.equal(attempts.length, 12);
  assert.deepEqual(result, { sustained: 0, missed: [1, 11] });
  assert.deepEqual(await localEndurance(async () => true), { sustained: 25, missed: [] });
});

test('private capacity requires five complete minutes for each sustained level', async () => {
  const minutes = [];
  const levels = await sustainedTrial(async (label, users, cycles) => {
    if (label === 'ramp') {
      assert.equal(cycles, 2);
      return true;
    }
    assert.equal(cycles, 12);
    minutes.push(users);
    return !(users === 2000 && label === 'hold-5');
  });
  assert.deepEqual(minutes, [...Array(5).fill(1000), ...Array(5).fill(2000)]);
  assert.deepEqual(levels, [1000]);
  assert.deepEqual(await sustainedTrial(async () => true), [1000, 2000]);
});

test('the private trial steps down on failure without combining partial holds', async () => {
  assert.deepEqual(await sustainedTrial(async (_, n) => n <= 500), [500]);
  assert.deepEqual(await sustainedTrial(async (_, n) => n <= 250), [250]);
  assert.deepEqual(await sustainedTrial(async label => label === 'ramp' || label !== 'hold-4'), []);
  assert.deepEqual(await sustainedTrial(async label => label === 'ramp'), []);
});

test('a failed minute resets the sustain count before stepping down', async () => {
  const tried = [];
  const sustained = await localSoak(async (label, level, cycles) => {
    assert.equal(cycles, 12);
    tried.push(level);
    return label !== 'soak-2';
  }, [250, 500]);
  assert.deepEqual(tried, [500, 500, 250, 250, 250, 250, 250]);
  assert.equal(sustained, 250);
  assert.equal(await localSoak(async () => true, [25]), 25);
  assert.equal(await localSoak(async label => label !== 'soak-5', [25]), 0);
  assert.equal(await localSoak(async label => label !== 'soak-4', [250, 500]), 0);
  assert.equal(await localSoak(async () => false, [25, 100]), 0);
});

test('only the two named local clusters qualify for backup and cutover', () => {
  const pg = { rootDir: 'fixture', binDir: 'tools', isExternal: false, host: '127.0.0.1', port: 34567,
    user: 'hot_test_user', dbName: 'hot_primary', url: 'postgresql://hot_test_user@127.0.0.1:34567/hot_primary' };
  localOnly(pg);
  for (const bad of [{ isExternal: true }, { rootDir: null }, { host: 'external.invalid' },
    { dbName: 'other' }, { url: pg.url + '?options=unexpected' }, { port: 5432 }]) {
    assert.throws(() => localOnly({ ...pg, ...bad }));
  }
  assert.throws(() => client('test', 128, 443));
});

test('the millionth account stays distinct with bounded batches and a sparse active cohort', async () => {
  const calls = [];
  const fake = { query: async (sql, args) => { calls.push({ sql, args }); return { rows: [{ n: 0 }] }; } };
  await populate(fake, 1_000_000, () => ({}), { active: 10000 });
  const users = calls.filter(x => x.sql.includes('INSERT INTO hot_ledger.users'));
  const history = calls.filter(x => x.sql.includes('INSERT INTO hot_ledger.transactions'));
  assert.equal(users.length, 40);
  assert.equal(users.at(-1).args[0], 1_000_000);
  assert.equal(history.length, 10);
  assert.deepEqual(history[0].args, [990001,991000]);
  assert.deepEqual(history.at(-1).args, [999001,1000000]);
  assert.equal(userId(1_000_000), 'TEST-1000000');
  assert.notEqual(userId(1_000_000), userId(100000));
  await assert.rejects(populate(fake, 1_000_001, () => ({})));
});

test('the simultaneous login test rejects a quota that resets on each gateway', async () => {
  function gateway() {
    let calls = 0;
    return { http: { send: async (_path, _token, body) => ++calls > 15 ?
      { status: 429, headers: { 'retry-after': '25' }, data: { scope: 'login' } } :
      { status: 200, data: { user: { id: userId(Number(body.identifier.match(/\d+/)[0])) }, token: 'token' } }
    } };
  }
  const single = gateway();
  const result = await signIns([single, single], 'fixture', 100);
  assert.equal(result.authenticated, 15);
  assert.equal(result.throttled, 9);
  await assert.rejects(signIns([gateway(), gateway()], 'fixture', 100), /Shared per-address/);
});

test('endurance records sign-in timeouts without counting them as throttles or successes', async () => {
  let calls = 0;
  const node = { http: { send: async () => {
    if (++calls <= 15) throw Object.assign(new Error('Timeout'), { name: 'AbortError' });
    return { status: 429, headers: { 'retry-after': '1' }, data: { scope: 'login' } };
  } } };
  const result = await signIns([node, node], 'fixture', 100, true);
  assert.equal(result.authenticated, 0);
  assert.equal(result.throttled, 9);
  assert.equal(result.timeouts, 15);
  calls = 0;
  await assert.rejects(signIns([node, node], 'fixture', 100), /Timeout/);
});

test('malformed success payloads and non-JSON responses fail the phase even below the error budget', async () => {
  for (const malformed of [() => ({}), () => { throw new SyntaxError(); }]) {
    const tokens = new Map([[1000000, 'fixture']]);
    const row = await measure({ users: 1, cycles: 1, offset: 999999, label: 'bad response', burst: true, tokens,
      stats: async () => ({ cpuMs: 0 }), send: async (_path, token) => {
        assert.equal(token, 'fixture');
        return { status: 200, data: { success: true, ...malformed() } };
      } });
    assert.equal(row.errors.invalid, 1);
    assert.equal(row.pass, false);
  }
});

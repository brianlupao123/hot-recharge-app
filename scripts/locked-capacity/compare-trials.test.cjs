const assert = require('node:assert/strict');
const { test } = require('node:test');
const { verifyHold, verifyRun, compare } = require('./compare-trials.cjs');

function minutes(users, count = 5) {
  return Array.from({length:count}, (_, i) => ({
    label:'hold-' + (i+1), users, planned:users*12, pass:true, durationSec:60
  }));
}

test('only full holds count, including after stepping down', () => {
  const missed = minutes(1000,4);
  assert.deepEqual(verifyHold(missed), []);
  missed.at(-1).pass = false;
  assert.deepEqual(verifyHold(missed.concat(minutes(500))), [500]);
  assert.throws(() => verifyHold(missed.concat(minutes(1000))));
  assert.throws(() => verifyHold(minutes(1000).reverse()));
  const short = minutes(2000);
  short[3].durationSec = 59;
  assert.throws(() => verifyHold(short));
});

test('a larger level on just one runner is excluded and different builds are rejected', () => {
  const run = {revision:'abc', levels:[1000,2000], removalPassed:true};
  const peer = {revision:'abc', levels:[1000], removalPassed:false};
  assert.deepEqual(compare(run,peer),{repeated:[1000],highest:1000,bothRemovalChecksPassed:false});
  assert.equal(compare(run,{...peer,levels:[500]}).highest,0);
  assert.throws(() => compare(run,{...peer,revision:'xyz'}));
  assert.throws(() => verifyRun([]),/Missing/);
  assert.throws(() => verifyRun([{stage:'start'},{stage:'start'}]),/duplicated/);
});

test('fixed confirmation needs complete workload, locked balances and exact audit coverage', () => {
  const locked = { users:1000000, accounts:4000000, history:100000, orders:0, events:0, reservations:0,
    changed:0, paused:true, released:false, gateways:2, pilotEnabled:false, debit:403, collection:503, webhook:503 };
  const rows = [
    { stage:'start', trial:true, confirm500:true, users:1000000, active:10000, poolLimit:8, revision:'a'.repeat(40) },
    { stage:'cluster', name:'hot_primary', tls:'TLSv1.3', fsync:'on', synchronous_commit:'on', full_page_writes:'on' },
    { stage:'logins', simultaneous:24, authenticated:15, throttled:9 },
    { stage:'locked', ...locked },
    ...minutes(500).map((row,i) => ({
      ...row, stage:'load', label:'soak-'+(i+1), cap:256, peakInflight:5, offeredRps:100,
      gateway:{gateways:[{poolSize:4,profile:{}},{poolSize:4,profile:{}}]},
      successes:6000, errors:{}, routes:{balance:{count:6000}}, latencyMs:{p95:20,p99:100}
    })),
    { stage:'traffic', scheduled:30000, successful:30000, auditRows:30000, sustained:500 },
    { stage:'coverage', matched:30000, distinct_ids:30000 },
    { stage:'verified', ...locked },
    { stage:'closed', gateways:0, clusters:0 }
  ];
  assert.deepEqual(verifyRun(rows,true).levels,[500]);
  assert.throws(() => verifyRun(rows));
  for (const [stage,fields] of [['coverage',{distinct_ids:29999}], ['verified',{changed:1}],
    ['load',{latencyMs:{p95:501,p99:600}}], ['load',{durationSec:59}]]) {
    assert.throws(() => verifyRun(rows.map(x => x.stage === stage ? {...x,...fields} : x),true));
  }
});

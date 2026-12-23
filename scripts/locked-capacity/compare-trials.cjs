// Independent, offline verification of two locked --capacity-trial JSONL artifacts.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

function verifyHold(rows) {
  const groups = new Map();
  for (const row of rows.filter(row => row.label.startsWith('hold-'))) {
    const group = groups.get(row.users) || [];
    assert.equal(row.label, 'hold-' + (group.length + 1));
    assert.equal(row.planned, row.users * 12);
    assert.ok(row.durationSec >= 60);
    assert.ok(group.length < 5 && group.every(previous => previous.pass));
    group.push(row);
    groups.set(row.users, group);
  }
  const levels = [];
  for (const [level, group] of groups) {
    if (group.length === 5 && group.every(row => row.pass)) levels.push(level);
  }
  return levels;
}

function verifyRun(records, confirmation = false) {
  const get = stage => {
    const selected = records.filter(row => row.stage === stage);
    assert.equal(selected.length, 1, 'Missing or duplicated stage ' + stage);
    return selected[0];
  };
  const start = get('start');
  assert.ok(start.trial && !start.smoke && !start.recoveryOnly && !start.profile);
  assert.equal(Boolean(start.confirm500), confirmation);
  assert.equal(start.users, 1000000);
  assert.equal(start.active, 10000);
  assert.equal(start.poolLimit, 8);
  assert.match(start.revision, /^[0-9a-f]{40}$/);
  const clusters = records.filter(row => row.stage === 'cluster');
  assert.deepEqual(clusters.map(row => row.name), confirmation ? ['hot_primary'] : ['hot_primary', 'hot_standby']);
  for (const cluster of clusters) {
    assert.match(cluster.tls, /^TLSv1\.[23]$/);
    assert.deepEqual([cluster.fsync,cluster.synchronous_commit,cluster.full_page_writes], ['on','on','on']);
  }
  const logins = get('logins');
  assert.deepEqual([logins.simultaneous,logins.authenticated,logins.throttled], [24,15,9]);
  const rows = records.filter(row => row.stage === 'load');
  const total = key => rows.reduce((sum, row) => sum + row[key], 0);
  const removal = confirmation ? undefined : rows.at(-1);
  if (confirmation) {
    assert.equal(rows.length,5);
    rows.forEach((row,i) => {
      assert.equal(row.label, 'soak-' + (i+1));
      assert.equal(row.users, 500);
    });
  } else {
    assert.deepEqual(rows.filter(row => row.label === 'ramp').map(row => row.users), [500,1000,2000,3000,4000,5000]);
    assert.equal(removal.label, 'one-gateway');
    assert.equal(removal.planned, removal.users * 5);
  }
  for (const row of rows) {
    assert.equal(row.cap, 256);
    assert.equal(row.offeredRps, row.users / 5);
    assert.equal(row.gateway.gateways.length, row === removal ? 1 : 2);
    assert.ok(row.gateway.gateways.every(g => g.poolSize <= start.poolLimit && g.profile));
    assert.ok(row.peakInflight <= row.cap);
    assert.ok(Number.isInteger(row.successes) && row.successes >= 0);
    const counts = Object.values(row.errors);
    assert.ok(counts.every(n => Number.isInteger(n) && n >= 0));
    assert.equal(row.planned, row.successes + counts.reduce((sum, n) => sum + n, 0));
    assert.equal(Object.values(row.routes).reduce((sum, x) => sum + x.count, 0), row.successes);
    assert.ok(!row.errors.invalid && !row.errors['401'] && !row.errors['403'] && !row.errors.ERR_ASSERTION);
    if (row.label === 'ramp') assert.equal(row.planned, row.users * 2);
    else if (row !== removal && !confirmation) assert.match(row.label, /^hold-[1-5]$/);
    const {p95, p99} = row.latencyMs;
    const pass = row.planned > 0 && row.successes * 1000 >= row.planned * 995 &&
      Number.isFinite(p95) && Number.isFinite(p99) && p95 <= 500 && p99 <= 1500 && !row.errors['429'];
    assert.equal(row.pass, pass, 'Phase result does not agree with measurements');
  }
  const levels = verifyHold(confirmation
    ? rows.map(row => ({...row,label:row.label.replace('soak-', 'hold-')})) : rows);
  if (confirmation) assert.deepEqual(levels,[500]);
  else {
    const holds = get('holds');
    assert.deepEqual(levels, holds.passed);
    assert.equal(holds.sustained, Math.max(0,...levels));
  }
  const traffic = get('traffic');
  assert.equal(traffic.scheduled, total('planned'));
  assert.equal(traffic.successful, total('successes'));
  assert.equal(traffic.sustained, Math.max(0,...levels));
  const coverage = get('coverage');
  assert.ok(traffic.auditRows >= traffic.successful);
  assert.equal(coverage.matched, traffic.successful);
  assert.equal(coverage.distinct_ids, traffic.successful);
  const locked = get('locked'), recovered = get(confirmation ? 'verified' : 'recovered');
  const restore = confirmation ? null : get('restore');
  for (const item of [locked,restore,recovered].filter(Boolean)) {
    assert.deepEqual([item.users,item.accounts,item.history,item.orders,item.events,item.reservations,item.changed],
      [1000000,4000000,100000,0,0,0,0]);
    assert.equal(item.paused, true);
    assert.equal(item.released, false);
  }
  for (const item of [locked,recovered]) {
    assert.deepEqual([item.gateways,item.pilotEnabled,item.debit,item.collection,item.webhook],[2,false,403,503,503]);
  }
  const closed = get('closed');
  assert.deepEqual([closed.gateways,closed.clusters],[0,0]);
  assert.equal(records.at(-1),closed);
  if (confirmation) return {revision:start.revision,levels,traffic,matched:coverage.matched};
  assert.equal(restore.fingerprintsMatch,true);
  assert.equal(restore.verifiedTables,15);
  const outage = get('outage');
  assert.deepEqual([outage.alive,outage.readiness,outage.recharge],[2,503,503]);
  assert.ok(restore.elapsedMs < outage.elapsedMs && outage.elapsedMs < recovered.elapsedMs);
  return {revision:start.revision,levels,traffic,removalPassed:removal.pass,matched:coverage.matched,
    backupMs:get('backup').ms, restoreMs:restore.ms, restartMs:recovered.cutoverMs};
}

function compare(a,b) {
  assert.equal(a.revision,b.revision,'Different snapshots');
  const repeated = a.levels.filter(n => b.levels.includes(n));
  return { repeated, highest: Math.max(0,...repeated), bothRemovalChecksPassed:a.removalPassed && b.removalPassed };
}

if (require.main === module) {
  assert.ok([4,5].includes(process.argv.length),'Pass two full capacity.jsonl files and an optional fixed confirmation');
  const contents = process.argv.slice(2).map(path => readFileSync(path,'utf8').trim());
  assert.equal(new Set(contents).size, contents.length, 'Cannot count the same run twice');
  const [a,b,fixed] = contents.map((text,i) => verifyRun(text.split(/\r?\n/).map(line => JSON.parse(line)), i === 2));
  // A fixed confirmation uses a separate driver revision. Check the server
  // trees independently before attributing a common result to the application.
  console.log(JSON.stringify({a,b,adaptive:compare(a,b),fixed}, null, 2));
}
module.exports = { verifyHold, verifyRun, compare };

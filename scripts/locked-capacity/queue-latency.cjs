// Isolate queueing from the network and database. Both modes run identical
// work. The first two transactions wait on a simulated 200 ms storage stall.
const assert = require('node:assert/strict');
const { setTimeout: sleep } = require('node:timers/promises');
const { PostgresBatch } = require('../../server/dist/infrastructure/persistence/postgresBatch');
const { distribution } = require('./traffic.cjs');

async function exercise(expand) {
  const seen = new Set();
  let peak = 0, active = 0;
  const stall = sleep(200);
  const batch = new PostgresBatch(String, async rows => {
    peak = Math.max(peak, ++active);
    for (const id of rows) {
      assert.ok(!seen.has(id), 'Unexpected resubmission');
      seen.add(id);
    }
    if (rows[0] < 128) await stall;
    active--;
    return rows;
  }, expand ? () => true : undefined);
  const slow = Array.from({ length: 128 }, (_, n) => batch.enqueue(n));
  const measurements = await Promise.all(Array.from({ length: 40 }, async (_, n) => {
    const start = performance.now();
    assert.equal(await batch.enqueue(128 + n), 128 + n);
    return performance.now() - start;
  }));
  assert.deepEqual(await Promise.all(slow), Array.from({ length: 128 }, (_, n) => n));
  await batch.close();
  assert.equal(seen.size, 168);
  assert.ok(peak <= (expand ? 3 : 2));
  return { peak, overflowBatches: batch.overflowBatches, simulatedStallMs: 200, writes: seen.size,
    independent: measurements.length, independentLatencyMs: distribution(measurements) };
}

(async () => {
  for (let pair = 1; pair <= 5; pair++) {
    for (const expand of pair % 2 ? [false, true] : [true, false]) {
      console.log(JSON.stringify({ pair, expand, ...await exercise(expand) }));
    }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

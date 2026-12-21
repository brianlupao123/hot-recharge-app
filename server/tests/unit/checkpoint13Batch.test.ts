import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { PostgresBatch } from '../../src/infrastructure/persistence/postgresBatch';

function latch() {
  let resolve!: () => void;
  const wait = new Promise<void>(done => { resolve = done; });
  return { wait, resolve };
}

test('slow batches yield spare capacity only to independent keys and never resubmit a write', { timeout: 5000 }, async () => {
  const release = latch(), third = latch(), finishThird = latch();
  const submitted: number[][] = [];
  let active = 0, peak = 0;
  const batch = new PostgresBatch<number, number>(n => String(n % 1000), async group => {
    const n = submitted.push(group);
    peak = Math.max(peak, ++active);
    if (n < 3) await release.wait;
    if (n === 3) {
      third.resolve();
      await finishThird.wait;
    }
    active--;
    return group;
  }, () => true);
  const rows = [...Array.from({ length: 128 }, (_, i) => i), 1000, 1127, 250, 251];
  const results = Promise.all(rows.map(n => batch.enqueue(n)));
  await third.wait;
  assert.deepEqual(submitted[2], [250, 251]);
  const extra = batch.enqueue(252);
  assert.equal(batch.backlog, 3);
  const done = batch.close();
  await assert.rejects(batch.enqueue(253), /closing/);
  finishThird.resolve();
  release.resolve();
  await done;
  assert.equal(await extra, 252);
  assert.deepEqual(await results, rows);
  assert.equal(peak, 3);
  assert.equal(batch.overflowBatches, 1);
  assert.deepEqual(submitted.flat().sort((a,b) => a-b), [...rows, 252].sort((a,b) => a-b));
});

test('duplicates alone do not consume the spare connection', async () => {
  const release = latch();
  let calls = 0;
  const batch = new PostgresBatch<number, number>(() => 'one', async rows => {
    calls++;
    await release.wait;
    return rows;
  }, () => true);
  const results = Promise.all(Array.from({ length: 65 }, (_, i) => batch.enqueue(i)));
  await sleep(40);
  assert.equal(calls, 2);
  assert.equal(batch.backlog, 63);
  release.resolve();
  await batch.close();
  assert.deepEqual(await results, Array.from({ length: 65 }, (_, i) => i));
  assert.equal(batch.overflowBatches, 0);
});

test('a saturated pool refuses overflow and a rejected statement fails just its callers', { timeout: 5000 }, async () => {
  const release = latch(), checked = latch();
  let calls = 0;
  const batch = new PostgresBatch<number, number>(String, async rows => {
    const n = ++calls;
    await release.wait;
    if (n === 1) throw new Error('write failed');
    return rows;
  }, () => { checked.resolve(); return false; });
  const results = Promise.allSettled(Array.from({ length: 130 }, (_, i) => batch.enqueue(i)));
  await checked.wait;
  assert.equal(calls, 2);
  release.resolve();
  await batch.close();
  assert.equal(batch.overflowBatches, 0);
  assert.deepEqual((await results).map(r => r.status), [...Array(64).fill('rejected'), ...Array(66).fill('fulfilled')]);
});

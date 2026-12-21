import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PostgresBatch } from '../../src/infrastructure/persistence/postgresBatch';

test('queued writes split duplicate keys and drain before close', async () => {
  const seen: number[] = [];
  const ids = Array.from({ length: 170 }, (_, i) => i);
  let active = 0, peak = 0;
  const batch = new PostgresBatch<number, number>(id => String(id % 13), async group => {
    assert.equal(new Set(group.map(n => n % 13)).size, group.length);
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setImmediate(resolve));
    seen.push(...group);
    active--;
    return group.map(n => n + 1000);
  });
  const writes = Promise.all(ids.map(id => batch.enqueue(id)));
  await batch.close();
  assert.deepEqual(await writes, ids.map(n => n + 1000));
  assert.deepEqual(seen.sort((a, b) => a - b), ids);
  assert.equal(peak, 2);
  await assert.rejects(batch.enqueue(0), /closing/);
});

test('a repeated key does not block unrelated keys in the same turn', async () => {
  const calls: string[][] = [];
  const batch = new PostgresBatch<string, string>(id => id, async group => {
    calls.push(group);
    return group;
  });
  const keys = ['busy', 'busy', 'busy', 'next', 'different'];
  assert.deepEqual(await Promise.all(keys.map(key => batch.enqueue(key))), keys);
  await batch.close();
  assert.deepEqual(calls, [['busy', 'next', 'different'], ['busy'], ['busy']]);
});

test('failed and incomplete statements reject the whole group without automatic replay', async () => {
  let calls = 0;
  const batch = new PostgresBatch<string, string>(id => id, async group => {
    calls++;
    if (calls === 1) throw new Error('Connection dropped');
    return calls === 2 ? [] : group;
  });
  const first = await Promise.allSettled(['a','b'].map(key => batch.enqueue(key)));
  assert.ok(first.every(x => x.status === 'rejected'));
  await assert.rejects(batch.enqueue('c'), /Incomplete/);
  assert.equal(await batch.enqueue('d'), 'd');
  assert.equal(calls, 3);
  await batch.close();
});

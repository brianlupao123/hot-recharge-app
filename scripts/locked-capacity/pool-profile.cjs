// Test-only instrumentation for the promise-based pg pool owned by this
// disposable gateway. Record aggregate times, never SQL text or parameters.
const { distribution } = require('./traffic.cjs');

function instrument(pool) {
  const original = pool.connect.bind(pool);
  let waits = [], holds = [], maxQueue = 0;
  pool.connect = async () => {
    const start = performance.now();
    const pending = original();
    maxQueue = Math.max(maxQueue, pool.waitingCount);
    const client = await pending;
    const acquired = performance.now();
    waits.push(acquired - start);
    // pg-pool assigns a fresh one-shot release method at each checkout.
    const release = client.release.bind(client);
    client.release = (...args) => {
      holds.push(performance.now() - acquired);
      return release(...args);
    };
    return client;
  };
  return () => {
    const snapshot = { checkouts: waits.length, maxQueue, waitMs: distribution(waits), holdMs: distribution(holds) };
    waits = []; holds = []; maxQueue = 0;
    return snapshot;
  };
}
module.exports = { instrument };

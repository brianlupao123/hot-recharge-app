import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPin, verifyPin, PIN_ITERATIONS, LEGACY_PIN_ITERATIONS } from '../../src/infrastructure/security/pinCrypto';
import { maskPii, sanitizeLog } from '../../src/infrastructure/security/piiMasker';
import { Database } from '../../src/services/database';

test('New PIN hashes have independent salts and 100,000 iterations', () => {
  const hash = hashPin('5210');
  assert.equal(hash.pinIterations, PIN_ITERATIONS);
  assert.notEqual(hashPin('5210').salt, hash.salt);
  assert.ok(verifyPin('5210', hash.salt, hash.pinHash, hash.pinIterations));
  assert.equal(verifyPin('0000', hash.salt, hash.pinHash, hash.pinIterations), false);
});
test('Legacy PIN digests verify and malformed or unexpected digests are rejected', () => {
  const record = hashPin('5210', 'legacy', LEGACY_PIN_ITERATIONS);
  assert.equal(verifyPin('5210', record.salt, record.pinHash), true);
  assert.equal(verifyPin('5210', record.salt, 'b'), false);
  assert.equal(verifyPin('5210', record.salt, record.pinHash, 1), false);
});
test('Fifth failed attempt locks the same identifier and IP until cooldown expires', async () => {
  const now = Date.now();
  const id = 'lockout@example.test';
  await Database.registerUser('Test Account', '0711111111', id, '4321');
  for (let failure = 0; failure < 4; failure++) assert.equal((await Database.attemptLogin(id, '9999', 'localhost', now)).retryAfter, undefined);
  assert.equal((await Database.attemptLogin(id, '9999', 'localhost', now)).retryAfter, 900);
  assert.equal((await Database.attemptLogin(id, '4321', 'localhost', now + 1_000)).retryAfter, 899);
  assert.ok((await Database.attemptLogin(id, '4321', 'localhost', now + 900_001)).user);
});
test('Candidate identity accepts both verified emails and the legacy alias', async () => {
  for (const identifier of ['lupaob@africau.edu', 'lupaobrian98@gmail.com', 'brianlupao98@gmail.com']) {
    const user = await Database.authenticateUser(identifier, '1234');
    assert.equal(user?.name, 'Brian Lupao');
  }
});
test('Phone, email, and National ID masks preserve the expected fragments', () => {
  assert.equal(maskPii('0784529134 lola@africau.edu 63-2019482-F-42'), '078****134 l***@africau.edu 63-*****-F-42');
});
test('Audit PII sanitizer removes nested and case-variant secret fields', () => {
  assert.deepEqual(sanitizeLog({ PIN: 'secret', nested: [{ authorization: 'secret', refresh_token: 'secret', password: 'secret', message: '0784529134' }], token: 'secret' }),
    { nested: [{ message: '078****134' }] });
});

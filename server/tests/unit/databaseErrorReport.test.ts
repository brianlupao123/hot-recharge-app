import assert from 'node:assert/strict';
import test from 'node:test';
import { describeDatabaseError } from '../../src/infrastructure/persistence/postgresLedgerStore';

test('database startup errors name the cause without leaking the connection string', () => {
  const described = describeDatabaseError({
    code: 'SELF_SIGNED_CERT_IN_CHAIN',
    message: 'self-signed certificate at postgresql://user:secret@db.internal/ledger',
    detail: 'Key (phone)=(0771234567) already exists.'
  });
  assert.equal(described, 'SELF_SIGNED_CERT_IN_CHAIN self-signed certificate at [database-url]');
  assert.equal(describeDatabaseError(undefined), 'NO_CODE');
});

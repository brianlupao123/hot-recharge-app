import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readConfig } from '../../src/config';

test('the platform revision takes precedence and malformed deployment metadata is never echoed', () => {
  const sha = 'ab'.repeat(20);
  assert.equal(readConfig({}).revision, null);
  assert.equal(readConfig({ HOT_RELEASE_SHA: sha }).revision, sha);
  assert.equal(readConfig({ RENDER_GIT_COMMIT: sha.toUpperCase(), HOT_RELEASE_SHA: 'cd'.repeat(20) }).revision, sha);
  for (const value of ['1234567', 'secret', sha + '0', sha + '\n']) {
    assert.equal(readConfig({ RENDER_GIT_COMMIT: value, HOT_RELEASE_SHA: sha }).revision, null);
  }
});

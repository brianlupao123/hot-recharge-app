import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('authentication opens without a preset account or personal data in field examples', () => {
  const model = readFileSync(new URL('../../src/viewmodels/useAuthViewModel.ts', import.meta.url), 'utf8');
  const screen = readFileSync(new URL('../../src/screens/LoginScreen.tsx', import.meta.url), 'utf8');
  for (const name of ['signInIdentifier', 'signInPin']) {
    const declaration = model.split('\n').find(line => line.includes('[' + name + ','));
    assert.match(declaration ?? '', /useState\((?:''|"")\)/);
  }
  for (const [, example] of screen.matchAll(/(?:placeholder|helperText)="([^"]*)"/g)) {
    assert.doesNotMatch(example, /\d{7}|@(?!example\.com\b)/);
  }
});

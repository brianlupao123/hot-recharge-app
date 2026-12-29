import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { isZeroAmount } from '../../src/components/ui/kpiTone';
import { STATUS_GROUP_COPY, COPILOT_SCOPE } from '../../src/copy/plainWords';
import { STATUS_GROUP_ORDER } from '../../src/domain/services/statusRollup';

const here = path.dirname(fileURLToPath(import.meta.url));
const mobile = file => readFile(path.resolve(here, '../..', file), 'utf8');

test('a figure of zero is never tinted', async () => {
  for (const zero of ['USD 0.00', '0.00 ZiG', '0', '$0', 0, 'USD 0']) assert.equal(isZeroAmount(zero), true, String(zero));
  for (const other of ['USD 12.50', '100.00 ZiG', '0.01', '-3', '\u2014', '', 'No data', null, undefined]) assert.equal(isZeroAmount(other), false, String(other));
  const card = await mobile('src/components/ui/KpiCard.tsx');
  assert.match(card, /isZeroAmount\(value\)/);
  assert.match(card, /tinted && borderColor/);
  assert.match(card, /tinted && valueColor/);
});

test('every status group has plain words, a short badge label and a tone, so no status falls back to a default', async () => {
  const tones = new Set(['success', 'warning', 'danger', 'info']);
  for (const group of STATUS_GROUP_ORDER) {
    const copy = STATUS_GROUP_COPY[group];
    assert.ok(copy, `missing copy for ${group}`);
    assert.ok(copy.label && copy.short && copy.meaning, `${group} needs label, short and meaning`);
    assert.ok(tones.has(copy.tone), `${group} has an unknown tone`);
    assert.ok(copy.short.length <= 28, `${group} badge label is too long for a badge`);
  }
  assert.match(STATUS_GROUP_COPY.CHECKING.short, /do not pay again/i);
  assert.equal(Object.keys(STATUS_GROUP_COPY).length, STATUS_GROUP_ORDER.length);
});

test('Vault cards use the same status wording as the status summary', async () => {
  const card = await mobile('src/components/vault/VaultTokenCard.tsx');
  assert.match(card, /statusGroupFor\(item\)/);
  assert.match(card, /STATUS_GROUP_COPY/);
  for (const old of [/FULFILLMENT PENDING/, /AWAITING PROVIDER/, /CHECK STATUS'/, /ZETDC PREPAID/, /RECHARGE PIN/, /KEYPAD RECHARGE TOKEN/]) {
    assert.doesNotMatch(card, old, `old wording is back: ${old}`);
  }
});

test('page banner has an eyebrow, an icon tile and an aside slot, and every banner uses an eyebrow and icon', async () => {
  const header = await mobile('src/components/ui/PageHeader.tsx');
  for (const part of [/eyebrow\?: string/, /icon\?: IconName/, /aside\?: React\.ReactNode/, /borderLeftWidth: 4/, /borderLeftColor: palette\.accent/]) {
    assert.match(header, part);
  }
  const dir = path.resolve(here, '../../src/screens');
  const missing = [];
  for (const name of await readdir(dir)) {
    if (!name.endsWith('.tsx')) continue;
    const source = await readFile(path.join(dir, name), 'utf8');
    if (source.includes('<PageHeader') && !(/eyebrow=/.test(source) && /icon=/.test(source))) missing.push(name);
  }
  assert.deepEqual(missing, [], `these banners have no eyebrow and icon: ${missing.join(', ')}`);
});

test('the Copilot says what it can and cannot do, and the drawer cannot place orders', async () => {
  assert.match(COPILOT_SCOPE, /does not place orders or change anything/);
  const drawer = await mobile('src/components/CopilotDrawer.tsx');
  assert.match(drawer, /COPILOT_SCOPE/);
  assert.doesNotMatch(drawer, /ApiService|rechargeRepository|executePurchase|completeRecharge/, 'the drawer must stay read-only');
});

test('export is unavailable when there is nothing to export', async () => {
  const vm = await mobile('src/viewmodels/useAnalyticsViewModel.ts');
  assert.match(vm, /const canExport = records\.length > 0 \|\| hasSummaryActivity/);
  assert.match(vm, /transactionCount \?\? 0\) > 0/);
  assert.match(vm, /if \(!canExport\) return/);
  const screen = await mobile('src/screens/AnalyticsScreen.tsx');
  assert.match(screen, /disabled=\{!vm\.canExport\}/);
  assert.match(screen, /Nothing to export yet/);
});

test('one command runs the whole local gate', async () => {
  const pkg = JSON.parse(await mobile('package.json'));
  assert.match(pkg.scripts.maintain, /tsc --noEmit/);
  assert.match(pkg.scripts.maintain, /tests\/run\.mjs/);
  assert.match(pkg.scripts.maintain, /git diff --check/);
});

import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { NEXT_STEP, OUTCOME_TONE, MORE_ITEMS, pendingOrdersText, nextStepFor } from '../../src/copy/plainWords';
import { ICON_PATHS } from '../../src/components/ui/iconPaths';

const here = path.dirname(fileURLToPath(import.meta.url));
const sourceRoot = path.resolve(here, '../../src');

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sourceFiles(full));
    else if (/\.(?:ts|tsx)$/.test(entry.name)) files.push(full);
  }
  return files;
}

const rel = file => path.relative(sourceRoot, file).split(path.sep).join('/');

/** Strip comments so notes such as "// was #EF4444" do not count as colours in use. */
function code(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

test('no emoji or decorative glyphs in the UI: icons come from the shared icon set', async () => {
  // Emoji, arrows, check marks, ballot boxes and dingbats. Plain bullets, dashes and the copyright sign are fine.
  const glyph = /[\u{1F000}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;
  const offenders = [];
  for (const file of await sourceFiles(sourceRoot)) {
    code(await readFile(file, 'utf8')).split(/\r?\n/).forEach((line, index) => {
      if (glyph.test(line)) offenders.push(`${rel(file)}:${index + 1}`);
    });
  }
  assert.deepEqual(offenders, [], `Use <Icon> instead of emoji or glyphs:\n${offenders.join('\n')}`);
});

test('raw hex and rgba colours stay inside the theme folder', async () => {
  const raw = /#[0-9A-Fa-f]{8}\b|#[0-9A-Fa-f]{6}\b|['"]#[0-9A-Fa-f]{3}['"]|\brgba?\s*\(/;
  const offenders = [];
  for (const file of await sourceFiles(sourceRoot)) {
    if (rel(file).startsWith('theme/')) continue;
    code(await readFile(file, 'utf8')).split(/\r?\n/).forEach((line, index) => {
      if (raw.test(line) && !/https?:\/\//.test(line)) offenders.push(`${rel(file)}:${index + 1}  ${line.trim()}`);
    });
  }
  assert.deepEqual(offenders, [], `Move these colours into theme/ tokens:\n${offenders.join('\n')}`);
});

test('every payment outcome has plain "what happens next" wording and a tone', () => {
  const kinds = ['DRAFT', 'PAUSED', 'QUEUED_OR_UNCERTAIN', 'AWAITING_PROVIDER', 'RESERVED', 'DELIVERED',
    'FULFILLMENT_PENDING', 'DECLINED', 'REFUND_PENDING', 'REFUNDED'];
  for (const kind of kinds) {
    assert.ok(NEXT_STEP[kind] && NEXT_STEP[kind].length > 20, `${kind} needs next-step wording`);
    assert.ok(['success', 'warning', 'danger', 'info'].includes(OUTCOME_TONE[kind]), `${kind} needs a tone`);
    assert.equal(nextStepFor(kind), NEXT_STEP[kind]);
  }
  // Outcomes where money may have moved must tell the person not to pay again.
  for (const kind of ['QUEUED_OR_UNCERTAIN', 'AWAITING_PROVIDER', 'FULFILLMENT_PENDING', 'REFUND_PENDING']) {
    assert.match(NEXT_STEP[kind], /do not pay again/i, `${kind} must say not to pay again`);
  }
});

test('offline outbox wording counts orders and stays silent at zero', () => {
  assert.equal(pendingOrdersText(0), '');
  assert.match(pendingOrdersText(1), /^1 order is waiting/);
  assert.match(pendingOrdersText(3), /^3 orders are waiting/);
});

test('More lists every screen that left the phone tab bar and each has an icon', () => {
  const routes = MORE_ITEMS.map(item => item.route);
  for (const required of ['Wallet', 'Utilities', 'Fleet', 'Analytics', 'Agent', 'Catalog', 'Settings']) {
    assert.ok(routes.includes(required), `More must list ${required}`);
  }
  for (const item of MORE_ITEMS) assert.ok(ICON_PATHS[item.icon], `${item.route} icon "${item.icon}" is missing from the icon set`);
});

test('navigation: four phone tabs plus More, a 248 px sidebar from 1024 px, and Sign Out behind a confirmation', async () => {
  const items = await readFile(path.join(sourceRoot, 'navigation/navItems.ts'), 'utf8');
  const bar = await readFile(path.join(sourceRoot, 'navigation/AppTabBar.tsx'), 'utf8');
  const navigator = await readFile(path.join(sourceRoot, 'navigation/AppNavigator.tsx'), 'utf8');
  assert.match(items, /SIDEBAR_WIDTH = 248/);
  assert.match(items, /SIDEBAR_BREAKPOINT = 1024/);
  for (const tab of ['Dashboard', 'ZESA', 'Airtime', 'Vault']) assert.match(items, new RegExp(`name: '${tab}'`));
  assert.match(bar, /name: 'More'/);
  assert.match(bar, /minHeight: 56/, 'phone tabs must be at least 48 dp tall');
  assert.match(bar, /ConfirmDialog/, 'Sign Out must be confirmed');
  assert.doesNotMatch(navigator, /headerRight/, 'Sign Out must not sit in the top header');
  assert.doesNotMatch(navigator, /navigate\('Zesa'\)/, 'the tab is named ZESA');
});

test('Settings is mapped to its ViewModel and owns sign out', async () => {
  const screen = await readFile(path.join(sourceRoot, 'screens/SettingsScreen.tsx'), 'utf8');
  const model = await readFile(path.join(sourceRoot, 'viewmodels/useSettingsViewModel.ts'), 'utf8');
  assert.match(screen, /viewmodels\/useSettingsViewModel/);
  assert.match(screen, /ConfirmDialog/);
  assert.match(model, /logout/);
});

test('no personal details or developer jargon are hardcoded in screens', async () => {
  const personal = /Brian Lupao|Africa University|\+263\s?78\s?452|LIVE SANDBOX|MVVM PROTOCOL|WAF bot guard|requiredOptions, metaData/;
  const offenders = [];
  for (const file of await sourceFiles(sourceRoot)) {
    if (/\.test\./.test(file)) continue;
    const text = code(await readFile(file, 'utf8'));
    if (personal.test(text)) offenders.push(rel(file));
  }
  assert.deepEqual(offenders, []);
});

test('sign-up is three steps with a review, keeps every account type, the captcha and the terms', async () => {
  const model = await readFile(path.join(sourceRoot, 'viewmodels/useAuthViewModel.ts'), 'utf8');
  const screen = await readFile(path.join(sourceRoot, 'screens/LoginScreen.tsx'), 'utf8');
  assert.match(model, /signUpStepCount: 3/);
  assert.match(model, /Review and create/);
  assert.match(model, /signUpReview/);
  for (const type of ['Individuals', 'Retail', 'Corporates', 'API Users']) assert.match(screen, new RegExp(`'${type}'`));
  assert.match(screen, /signUpProblem\('captcha'\)/);
  assert.match(screen, /signUpProblem\('terms'\)/);
  assert.match(screen, /vm\.signUpReview\.map/);
  // The review must never print the PIN in clear text.
  assert.doesNotMatch(model, /label: 'PIN', value: signUpPin\s*[,}]/);
});

test('new shared controls keep 48 dp targets and accessible roles', async () => {
  const chip = await readFile(path.join(sourceRoot, 'components/ui/Chip.tsx'), 'utf8');
  const tip = await readFile(path.join(sourceRoot, 'components/ui/FieldTip.tsx'), 'utf8');
  const dialog = await readFile(path.join(sourceRoot, 'components/ui/Dialog.tsx'), 'utf8');
  assert.match(chip, /minHeight: 48/);
  assert.match(chip, /accessibilityState=/);
  assert.match(tip, /minWidth: 48/);
  assert.match(tip, /accessibilityRole="button"/);
  assert.match(dialog, /accessibilityViewIsModal/);
  assert.match(dialog, /onRequestClose/);
});

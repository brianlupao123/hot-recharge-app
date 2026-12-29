import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { harareBusinessDate, reportFileName, buildReportCsv, maskTarget, csvCell } from '../../src/domain/services/reportExport';
import { rollupStatuses, statusGroupFor } from '../../src/domain/services/statusRollup';
import { buildStatusItems, STATUS_GROUP_COPY, MORE_ITEMS, REPORT_READ_ONLY_NOTE } from '../../src/copy/plainWords';
import { QUICK_GUIDES, GLOSSARY, ROLE_GUIDES } from '../../src/copy/manualContent';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = file => readFile(path.resolve(here, '../../src', file), 'utf8');

// Fictional data only.
const sample = (overrides = {}) => ({
  id: 'rec-1',
  agentReference: 'REF-1001',
  type: 'ZESA',
  target: '01234567890',
  amount: 10,
  currency: 'USD',
  token: '11112222333344445555',
  pin: '987654321',
  pinSerial: 'SER-0001',
  receiptNumber: 'R-1',
  status: 'SUCCESS',
  timestamp: '2026-12-23T22:30:00.000Z',
  vatAmount: 0,
  ...overrides
});

test('report file name uses the Africa/Harare business date', () => {
  assert.equal(harareBusinessDate(new Date('2026-12-23T21:59:59Z')), '2026-12-23');
  assert.equal(harareBusinessDate(new Date('2026-12-23T22:00:00Z')), '2026-12-24');
  assert.equal(reportFileName(new Date('2026-12-23T22:30:00Z')), 'hot-recharge-report-2026-12-24.csv');
});

test('CSV export never contains token digits, PINs or full recipient numbers', () => {
  const csv = buildReportCsv(null, [sample()]);
  assert.ok(!csv.includes('11112222333344445555'), 'token digits must not be exported');
  assert.ok(!csv.includes('987654321'), 'PIN must not be exported');
  assert.ok(!csv.includes('SER-0001'), 'PIN serial must not be exported');
  assert.ok(!csv.includes('01234567890'), 'full recipient must not be exported');
  assert.ok(csv.includes('*******7890'));
  assert.ok(csv.includes('2026-12-24 00:30'), 'times are shown in Harare time');
  assert.ok(csv.includes('REF-1001'));
});

test('CSV cells are quoted and cannot start a spreadsheet formula', () => {
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell('+263'), "'+263");
  assert.equal(csvCell(undefined), '');
  assert.equal(maskTarget('1234'), '1234');
});

test('CSV includes the summary block when analytics are available', () => {
  const csv = buildReportCsv({
    totalSpentUsd: 12.5, totalSpentZig: 100, zesaTotalUsd: 10, airtimeTotalUsd: 2.5, bundlesTotalUsd: 0,
    monthlySavingsLifeline: 1, topMeter: 'x', teloneTotal: { USD: 0, ZiG: 0 }, nyaradzoTotal: { USD: 0, ZiG: 0 }
  }, []);
  assert.ok(csv.startsWith('Summary,Amount,Currency'));
  assert.ok(csv.includes('Settled spending,12.50,USD'));
  assert.ok(csv.includes('Settled spending,100.00,ZiG'));
});

test('status roll-up separates waiting offline from checking and never hides a group by colour alone', () => {
  assert.equal(statusGroupFor(sample({ syncStatus: 'QUEUED_OFFLINE' })), 'WAITING_OFFLINE');
  const counts = rollupStatuses([sample({ syncStatus: 'QUEUED_OFFLINE' }), sample({ id: 'rec-2', syncStatus: 'QUEUED_OFFLINE' })]);
  assert.equal(counts.WAITING_OFFLINE, 2);
  const items = buildStatusItems(counts);
  assert.equal(items.length, 1, 'groups with a zero count are left out');
  assert.equal(items[0].label, 'Waiting offline');
  assert.ok(items[0].meaning.length > 20, 'every status carries a plain-words meaning');
  assert.match(STATUS_GROUP_COPY.CHECKING.label, /do not pay again/i);
  assert.match(STATUS_GROUP_COPY.CHECKING.label, /^Checking with network/);
});

test('user manual covers every service, every account type and the required glossary', () => {
  assert.deepEqual(QUICK_GUIDES.map(guide => guide.key), ['zesa', 'airtime', 'bundles', 'utilities']);
  assert.deepEqual(ROLE_GUIDES.map(guide => guide.role), ['Individuals', 'Retail', 'Corporates', 'API Users']);
  const terms = GLOSSARY.map(entry => entry.term).join(' | ');
  for (const needle of ['Four separate wallets', '0% VAT Utility', 'Lifeline Tier 1', 'Two-stage reservation', 'Waiting offline', 'do not pay again']) {
    assert.ok(terms.includes(needle), `glossary is missing "${needle}"`);
  }
  assert.ok(MORE_ITEMS.some(item => item.route === 'Manual'), 'Manual is reachable from More and the sidebar');
});

test('screens wire the new pieces without leaving the MVVM pattern', async () => {
  const navigator = await src('navigation/AppNavigator.tsx');
  assert.match(navigator, /name="Manual"/);
  assert.match(await src('screens/ManualScreen.tsx'), /useManualViewModel/);

  const analytics = await src('screens/AnalyticsScreen.tsx');
  assert.match(analytics, /REPORT_READ_ONLY_NOTE/);
  assert.match(analytics, /Export \/ Share CSV/);
  assert.match(analytics, /StatusSummary/);
  assert.match(REPORT_READ_ONLY_NOTE, /never alters balances or settlements/);
  assert.match(await src('screens/VaultScreen.tsx'), /StatusSummary/);

  const vm = await src('viewmodels/useAnalyticsViewModel.ts');
  assert.match(vm, /Platform\.OS === 'web'/);
  assert.match(vm, /new Blob\(/);
  assert.match(vm, /Share\.share\(/);
});

test('narrow-screen layout fixes: dashboard header wraps, input can shrink, PIN fields stack, demo button is secondary', async () => {
  const styles = await src('components/dashboard/dashboard.styles.ts');
  assert.match(styles, /header: \{[^}]*flexWrap: 'wrap'[^}]*gap: Tokens\.spacing\.sm/s);
  assert.match(styles, /headerBrand: \{[^}]*flex: 1[^}]*minWidth: 160/s);
  assert.match(await src('components/dashboard/DashboardHeader.tsx'), /dashboardStyles\.headerBrand/);

  assert.match(await src('components/ui/Input.tsx'), /input: \{[^}]*minWidth: 0/s);

  const login = await src('screens/LoginScreen.tsx');
  assert.match(login, /styles\.pinRow, !isWide && styles\.pinRowStacked/);
  assert.match(login, /pinRowStacked: \{\s*flexDirection: 'column'/);
  // Stacked PIN columns must keep their natural height. On react-native-web `flex: 0` becomes
  // `flex-basis: 0px`, which collapsed both columns to zero height so Confirm PIN covered Security PIN at 360 px.
  assert.equal((login.match(/style=\{isWide \? styles\.pinCol : undefined\}/g) || []).length, 2);
  assert.doesNotMatch(login, /pinColStacked/);

  const landing = await src('screens/LandingScreen.tsx');
  assert.match(landing, /<Button variant="secondary"[\s\S]*?Open demo preview<\/Button>/);
  assert.match(landing, /<Container[^>]*>\s*<Button variant="secondary"/);
});

test('screens and components use plain words, and the nav header does not repeat the page title', async () => {
  const { readdir } = await import('node:fs/promises');
  const jargon = /Universal Pinless|Universal Route|Product #?\d{3}|Recipient Handset|Settlement Payment Method|mandatory holder verification|AUDIT LEDGER|SIGNED TRANSACTION RECEIPTS|TOKENS & PINS ARCHIVE|SUCCESS & FAILURE AUDIT|StockAccount pays|IDEMPOTENT|SETTLEMENT-VERIFIED|COMMERCIAL TILL|VERIFIED FLEET|Agent Console|minor-unit/;
  const offenders = [];
  for (const dir of ['screens', 'components', 'copy']) {
    const walk = async directory => {
      for (const entry of await readdir(path.resolve(here, '../../src', directory), { withFileTypes: true })) {
        const rel = `${directory}/${entry.name}`;
        if (entry.isDirectory()) await walk(rel);
        else if (/\.tsx?$/.test(entry.name) && jargon.test(await src(rel))) offenders.push(rel);
      }
    };
    await walk(dir);
  }
  assert.deepEqual(offenders, [], `Plain words please:\n${offenders.join('\n')}`);
  assert.doesNotMatch(await src('viewmodels/useAirtimeViewModel.ts'), /Product 100|Product 200|Universal Pinless/);

  const navigator = await src('navigation/AppNavigator.tsx');
  assert.match(navigator, /headerTitle: sidebar \? 'HOT Recharge' : ''/);
  assert.doesNotMatch(navigator, /headerTitle: SCREEN_COPY\.\w+\.title \}/);
});

test('page header is a banner card with a 4 dp accent rule, and the footer is non-personal', async () => {
  const header = await src('components/ui/PageHeader.tsx');
  assert.match(header, /borderLeftWidth: 4/);
  assert.match(header, /borderLeftColor: palette\.accent/);
  assert.match(header, /borderColor: palette\.surfaceBorder/);
  assert.match(header, /padding: Tokens\.spacing\.md/);

  const footer = await src('components/landing/LandingFooter.tsx');
  assert.match(footer, /HOT Recharge V3 Platform \u00B7 Built for Zimbabwe \u00B7 Offline Vault Ready/);
  assert.doesNotMatch(footer, /\+263|Africa University|Brian/);

  const summary = await src('components/ui/StatusSummary.tsx');
  assert.match(summary, /borderLeftWidth: 4/);
  assert.match(summary, /tabular-nums/);
});

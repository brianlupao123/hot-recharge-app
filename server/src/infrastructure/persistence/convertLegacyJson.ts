import { createHash } from 'node:crypto';
import { mkdir, readFile, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { Money } from '../../domain/value-objects/Money';
import { AtomicJsonLedgerStore } from './atomicJsonLedgerStore';
import type { LedgerState } from './ledgerStore';

// Offline only. The digest must come from a known pre-journal backup record.
// Never call this from store startup or for a damaged current snapshot.
export async function convertLegacyJson(source: string, destination: string, approvedSha256: string) {
  const input = await realpath(source);
  if (!input.endsWith('.json') || !/^[a-f0-9]{64}$/i.test(approvedSha256)) throw new Error('Reviewed JSON backup required');
  const bytes = await readFile(input);
  if (createHash('sha256').update(bytes).digest('hex') !== approvedSha256.toLowerCase()) {
    throw new Error('Legacy backup digest mismatch');
  }
  const state: LedgerState = JSON.parse(bytes.toString('utf8'));
  if (!state?.meta?.initializedAt || !Array.isArray(state.users) || !Array.isArray(state.transactions) ||
      !Array.isArray(state.reservations) || !Array.isArray(state.auditLogs) || !state.attempts ||
      !state.idempotency || !state.fiscalInvoices ||
      ['journalVersion','ledgerEntries','ledgerOffsets'].some(k => Object.hasOwn(state,k))) {
    throw new Error('Expected a complete pre-journal snapshot');
  }
  for (const u of state.users) {
    const amounts = u.stockBalances ?? [u.walletBalanceZig,0,u.walletBalanceUsd,0];
    if (amounts.length !== 4 || amounts.some(v => Money.minorUnits(v) < 0) ||
        amounts[0] !== u.walletBalanceZig || amounts[2] !== u.walletBalanceUsd) {
      throw new Error('Reconcile wallet mirrors before migration');
    }
  }
  delete state.meta.pilotRelease;
  state.systemControls = { purchasesPaused: true, pauseReason: 'Legacy backup requires reconciliation',
    updatedAt: new Date().toISOString(), updatedBy: 'offline-migration' };
  // Exclusive directory creation ensures a repeat never replaces any input or prior output.
  await mkdir(destination, { mode: 0o700 });
  const store = new AtomicJsonLedgerStore(join(destination, 'converted.json'), () => state, {allowDemoAliases:false});
  try { return await store.verifyLedgerJournal(); }
  finally { await store.close(); }
}

if (require.main === module) {
  const [, , source, destination, digest] = process.argv;
  if (process.env.HOT_PILOT_ENABLED !== 'false' || !source || !destination || !digest || process.argv.length !== 5) {
    throw new Error('Disable the pilot and pass the pre-journal backup, new directory and approved SHA-256');
  }
  convertLegacyJson(source, destination, digest).then(report => {
    console.log(JSON.stringify({ accounts: report.accountsChecked, entries: report.journalEntries,
      discrepancies: report.discrepancyCount, purchasesPaused: true }));
    if (report.discrepancyCount) process.exitCode = 1;
  }).catch(() => {
    console.error('Legacy conversion failed. Retain the original and review the isolated copy.');
    process.exitCode = 1;
  });
}

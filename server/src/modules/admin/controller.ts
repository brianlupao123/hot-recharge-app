import type { AppServices } from '../serviceContext';
import { STOCK_ACCOUNTS_DEFAULT } from '../../infrastructure/hot-v3/hotV3FallbackCatalog';
import { Money } from '../../domain/value-objects/Money';
import { statutoryTaxPolicy } from '../../domain/tariffs/statutoryTaxPolicy';
import { transactionStockAccount } from '../../services/database';

export async function reconciliationReport({ database, liveGateway }: AppServices) {
  const [stock, transactions] = await Promise.all([liveGateway.getStockAccounts(), database.getTransactions(Infinity)]);
  const rows = STOCK_ACCOUNTS_DEFAULT.map(account => {
    const accountTypeId = account.accountTypeId;
    const counts = { SUCCESS: 0, FAILED: 0, RESERVED: 0, PENDING: 0 };
    let debitCents = 0;
    let vatCents = 0;
    let recordedVatCents = 0;
    for (const tx of transactions) {
      if (transactionStockAccount(tx) !== accountTypeId) continue;
      counts[tx.status]++;
      if (tx.status === 'SUCCESS') {
        const gross = Money.minorUnits(tx.amount);
        debitCents += gross;
        vatCents += statutoryTaxPolicy(gross, accountTypeId).vatCents;
        recordedVatCents += Money.minorUnits(tx.vatAmount);
      }
    }
    return {
      accountTypeId, currency: account.currency, balance: stock.find(item => item.accountTypeId === accountTypeId)?.balance ?? null,
      counts, totalDebited: debitCents / 100, vatAmount: vatCents / 100, recordedVatAmount: recordedVatCents / 100,
      vatRate: statutoryTaxPolicy(0, accountTypeId).vatRate
    };
  });
  const counts = { SUCCESS: 0, FAILED: 0, RESERVED: 0, PENDING: 0 };
  for (const row of rows) for (const status of Object.keys(counts) as (keyof typeof counts)[]) counts[status] += row.counts[status];
  const vatSummary = (vatRate: number) => (['USD', 'ZiG'] as const).map(currency => ({
    rate: vatRate, currency,
    amount: rows.filter(row => row.vatRate === vatRate && row.currency === currency).reduce((sum, row) => sum + row.vatAmount, 0)
  }));
  return { accounts: rows, counts, vat: [...vatSummary(0), ...vatSummary(0.15)], upstream: liveGateway.getTelemetry(), authStatus: liveGateway.getAuthStatus() };
}

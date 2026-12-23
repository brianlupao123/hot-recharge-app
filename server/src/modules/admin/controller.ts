import { STOCK_ACCOUNTS_DEFAULT } from '../../infrastructure/hot-v3/hotV3FallbackCatalog';
import { statutoryTaxPolicy } from '../../domain/tariffs/statutoryTaxPolicy';
import { AppServices } from '../serviceContext';

export async function reconciliationReport({ database, liveGateway }: AppServices) {
  const [stock, summary, journal] = await Promise.all([
    liveGateway.getStockAccounts(),
    database.getReconciliationSummary(),
    database.verifyLedgerJournal()
  ]);
  const aggByAccount = new Map(summary.byAccount.map(item => [item.accountTypeId, item]));
  const rows = STOCK_ACCOUNTS_DEFAULT.map(account => {
    const accountTypeId = account.accountTypeId as 1 | 2 | 3 | 4;
    const agg = aggByAccount.get(accountTypeId) ?? {
      accountTypeId,
      counts: { SUCCESS: 0, FAILED: 0, RESERVED: 0, PENDING: 0 },
      debitCents: 0,
      expectedVatCents: 0,
      recordedVatCents: 0
    };
    return {
      accountTypeId,
      currency: account.currency,
      balance: stock.find(item => item.accountTypeId === accountTypeId)?.balance ?? null,
      counts: agg.counts,
      totalDebited: agg.debitCents / 100,
      vatAmount: agg.expectedVatCents / 100,
      recordedVatAmount: agg.recordedVatCents / 100,
      vatRate: statutoryTaxPolicy(0, accountTypeId).vatRate
    };
  });

  const vatSummary = (vatRate: number) =>
    (['USD', 'ZiG'] as const).map(currency => ({
      rate: vatRate,
      currency,
      amount: rows
        .filter(row => row.vatRate === vatRate && row.currency === currency)
        .reduce((sum, row) => sum + row.vatAmount, 0)
    }));

  return {
    accounts: rows,
    counts: summary.counts,
    vat: [...vatSummary(0), ...vatSummary(0.15)],
    journal,
    upstream: liveGateway.getTelemetry(),
    authStatus: liveGateway.getAuthStatus()
  };
}

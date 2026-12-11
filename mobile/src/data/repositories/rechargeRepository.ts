import { randomUUID } from 'expo-crypto';
import { hotV3 } from '../datasources/hotV3RemoteDataSource';
import { DEFAULT_STOCK_ACCOUNTS, FALLBACK_BUNDLES, FALLBACK_PRODUCTS, FALLBACK_STOCK_BY_PRODUCT } from '../datasources/v3CatalogSeed';
import { HttpError, TransportError } from '../../core/http/apiClient';
import { getSession } from '../../core/storage/secureSessionStore';
import { readLocal, updateLocal } from '../../core/storage/localStorage';
import { vaultStorage } from '../../core/storage/vaultStorage';
import { getSavedMeters, saveSavedMeters } from '../../core/storage/meterFleetStorage';
import { syncOnce } from '../../core/sync/singleFlightOutbox';
import { lifelineEstimator } from '../../domain/services/lifelineEstimator';
import { spendingAnalytics } from '../../domain/services/spendingAnalytics';
import type { IRechargeRepository } from '../../domain/repositories/IRechargeRepository';
import type { AgentMetrics, Currency, PaymentMethod, QueuedTransaction, RechargeInput, RechargeResult, SavedMeter, StockAccountItem, StoredToken } from '../../domain/entities/recharge';

async function identity() {
  const session = await getSession();
  return session.token ? 'server:' + session.user?.id : session.user?.id?.startsWith('LOCAL-') ? session.user.id : 'preview';
}

function withOffline<T>(fetcher: () => Promise<T>, fallback: () => T | Promise<T>) {
  return fetcher().catch(error => {
    if (!(error instanceof TransportError)) throw error;
    return fallback();
  });
}

function typeFor(productId: number, productCode?: string): StoredToken['type'] {
  if ([41, 24].includes(productId)) return 'ZESA';
  if ([15, 42].includes(productId)) return 'NYARADZO';
  if ([30, 31, 32, 33, 40].includes(productId)) return 'TELONE';
  if (productId === 35) return 'PIN';
  return productCode || [111, 16, 47].includes(productId) ? 'BUNDLE' : 'AIRTIME';
}

function toVault(result: RechargeResult, input: RechargeInput, queued = false): StoredToken {
  if (!result?.reference || !result.status) throw new Error('The gateway returned no transaction result.');
  const type = typeFor(input.productId, input.productCode);
  const vat = ['ZESA', 'NYARADZO'].includes(type) ? 0 : Math.round(Math.round(input.amount * 100) * 15 / 115) / 100;
  return { ...result, id: result.reference, type, productId: input.productId, target: result.target || input.target,
    receiptNumber: result.receiptNumber || result.reference, vatAmount: vat, syncStatus: queued ? 'QUEUED_OFFLINE' : 'SYNCED' };
}

async function record(scope: string, result: RechargeResult, input: RechargeInput, queued = false) {
  const entry = toVault(result, input, queued);
  await vaultStorage(scope).save(entry);
  if (result.status === 'FAILED') throw new Error(result.message || 'The recharge was declined.');
  return { ...result, receiptNumber: entry.receiptNumber };
}

const outboxKey = (scope: string) => '@hot_recharge_offline_outbox:' + scope;

const railNames: Record<string, PaymentMethod> = { ECOCASH: 'EcoCash', ONEMONEY: 'OneMoney', INNBUCKS: 'InnBucks', CARD: 'Card', WALLET: 'Wallet' };

export const ApiService = {
  async getStockAccounts(): Promise<StockAccountItem[]> {
    const scope = await identity();
    const key = '@hot_recharge_stock_accounts:' + scope;
    return withOffline(async () => {
      const accounts = await hotV3.accounts();
      await updateLocal(key, DEFAULT_STOCK_ACCOUNTS, () => accounts).catch(() => undefined);
      return accounts;
    }, () => readLocal(key, scope === 'preview' ? DEFAULT_STOCK_ACCOUNTS : []));
  },
  async updateLocalStockAccount(accountTypeId: number, delta: number) {
    const key = '@hot_recharge_stock_accounts:' + await identity();
    return updateLocal(key, DEFAULT_STOCK_ACCOUNTS, accounts => accounts.map(account => account.accountTypeId === accountTypeId
      ? { ...account, balance: Math.max(0, Math.round((account.balance + delta) * 100) / 100) } : account));
  },
  getProducts: () => withOffline(hotV3.products, () => FALLBACK_PRODUCTS),
  getProductStock: (id: number) => withOffline(() => hotV3.stock(id), () => FALLBACK_STOCK_BY_PRODUCT[id] ?? []),
  getBundles: () => withOffline(hotV3.bundles, () => FALLBACK_BUNDLES),
  verifyCustomer: (id: number, target: string) => hotV3.customer(id, target),
  estimateZesaUnits: (amount: number) => withOffline(() => hotV3.estimate(amount), () => lifelineEstimator(amount)),

  async recharge(input: RechargeInput) {
    const scope = await identity();
    const agentReference = 'APP-' + randomUUID();
    const payload = { ...input, agentReference };
    let result: RechargeResult;
    try { result = await hotV3.recharge(payload); }
    catch (error) {
      if (!(error instanceof TransportError)) throw error;
      await updateLocal<QueuedTransaction[]>(outboxKey(scope), [], queue => [
        ...queue, { id: agentReference, payload, createdAt: new Date().toISOString(), retryCount: 0 }
      ]);
      result = { ...payload, reference: agentReference, status: 'PENDING', timestamp: new Date().toISOString(),
        message: 'Queued for submission when connected.' };
      return record(scope, result, input, true);
    }
    return record(scope, result, input);
  },
  async reserveRecharge(input: RechargeInput) {
    const scope = await identity();
    const result = await hotV3.reserve({ ...input, agentReference: 'RES-' + randomUUID() });
    return record(scope, result, input);
  },
  async completeRecharge(reservation: RechargeResult, input: RechargeInput) {
    const scope = await identity();
    return record(scope, await hotV3.complete(reservation.agentReference), input);
  },
  async checkTransactionStatus(reference: string) {
    const scope = await identity();
    const stored = (await vaultStorage(scope).list()).find(item => item.id === reference || item.agentReference === reference);
    return withOffline(async () => {
      try {
        const data = await hotV3.transaction(reference);
        if (!data) return stored;
        const item = toVault(data, { productId: data.productId ?? stored?.productId ?? 0,
          target: data.target ?? stored?.target, currency: data.currency, amount: data.amount });
        await vaultStorage(scope).save(item);
        return item;
      } catch (error) {
        if (error instanceof HttpError && error.status === 404 && stored) return stored;
        throw error;
      }
    }, () => stored);
  },
  async queueOutboxTransaction(payload: QueuedTransaction['payload']) {
    if (!payload.agentReference) throw new Error('An agent reference is required.');
    const scope = await identity();
    await updateLocal<QueuedTransaction[]>(outboxKey(scope), [], rows => rows.some(row => row.id === payload.agentReference) ? rows
      : [...rows, { id: payload.agentReference, payload, createdAt: new Date().toISOString(), retryCount: 0 }]);
  },
  async getOutboxQueue() { return readLocal<QueuedTransaction[]>(outboxKey(await identity()), []); },
  async syncOfflineOutbox() {
    const scope = await identity();
    return syncOnce(scope, async () => {
      let synced = 0;
      for (const item of await readLocal<QueuedTransaction[]>(outboxKey(scope), [])) {
        if (scope !== await identity()) break;
        try {
          const result = await hotV3.recharge(item.payload);
          await vaultStorage(scope).save(toVault(result, item.payload));
        } catch (error) {
          if (error instanceof HttpError && [400, 403, 422].includes(error.status)) {
            await vaultStorage(scope).save(toVault({ ...item.payload, reference: item.id, status: 'FAILED',
              timestamp: new Date().toISOString(), message: error.message }, item.payload));
          } else {
            if (!(error instanceof TransportError)) throw error;
            break;
          }
        }
        await updateLocal<QueuedTransaction[]>(outboxKey(scope), [], queue => queue.filter(row => row.id !== item.id));
        synced++;
      }
      return synced;
    });
  },
  async batchRecharge(meters: { meterNumber: string; customerName: string; amount: number; currency: Currency }[]) {
    const results = [];
    for (const meter of meters) results.push(await ApiService.recharge({
      productId: meter.currency === 'USD' ? 41 : 24, target: meter.meterNumber, amount: meter.amount, currency: meter.currency
    }));
    return results;
  },
  async saveToOfflineVault(item: StoredToken) { await vaultStorage(await identity()).save(item); },
  async getOfflineVault() { return vaultStorage(await identity()).list(); },
  async getSavedMeters() { return getSavedMeters(await identity()); },
  async saveSavedMeters(items: SavedMeter[]) { await saveSavedMeters(await identity(), items); },

  async getAnalytics() {
    const scope = await identity();
    const stored = await vaultStorage(scope).list();
    const rows = await withOffline(hotV3.transactions, () => []);
    const latest = new Map(stored.map(item => [item.agentReference || item.receiptNumber, item]));
    for (const item of rows ?? []) {
      const record = toVault(item, { productId: item.productId, target: item.target, currency: item.currency, amount: item.amount });
      latest.set(record.agentReference || record.receiptNumber, record);
    }
    return spendingAnalytics([...latest.values()]);
  },
  async getAgentMetrics(): Promise<AgentMetrics> {
    const [accounts, metrics] = await Promise.all([ApiService.getStockAccounts(), withOffline(hotV3.agentMetrics, () => ({}))]);
    return { isAgentMode: true, floatBalanceUsd: accounts.find(item => item.accountTypeId === 3)?.balance ?? 0,
      floatBalanceZig: accounts.find(item => item.accountTypeId === 1)?.balance ?? 0, commissionsEarnedUsd: metrics.commissionsEarnedUsd ?? 0,
      todaySalesCount: metrics.todaySalesCount ?? 0, tillNumber: metrics.tillNumber ?? '—',
      commissionRates: { airtime: 'Rate supplied at settlement', zesa: 'Rate supplied at settlement' } };
  },
  generateFiscalInvoice(payload: { transactionId: string; receiptNumber: string; customerName: string; amount: number;
    currency: Currency; productDescription?: string; productId?: number }) {
    return hotV3.invoice(payload);
  },
  initiateMobilePayment(payload: { method: string; phone: string; amount: number; currency: Currency; rechargeReference?: string; purpose?: 'deposit' }) {
    const method = railNames[payload.method.trim().split(/\s+/)[0].toUpperCase()];
    if (!method) throw new Error('Choose an available payment method.');
    return hotV3.payment({ phoneNumber: payload.phone, amount: payload.amount, currency: payload.currency,
      paymentMethod: method, rechargeReference: payload.rechargeReference, purpose: payload.purpose });
  }
};

export const rechargeRepository: IRechargeRepository = ApiService;

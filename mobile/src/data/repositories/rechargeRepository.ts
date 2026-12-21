import { paymentCapabilities } from '../../domain/services/paymentCapabilities';
import { randomUUID } from 'expo-crypto';
import { hotV3 as defaultHotV3 } from '../datasources/hotV3RemoteDataSource';
import { DEFAULT_STOCK_ACCOUNTS, FALLBACK_BUNDLES, FALLBACK_PRODUCTS, FALLBACK_STOCK_BY_PRODUCT } from '../datasources/v3CatalogSeed';
import { HttpError, TransportError } from '../../core/http/apiClient';
import { getSession as defaultGetSession } from '../../core/storage/secureSessionStore';
import { readLocal as defaultReadLocal, updateLocal as defaultUpdateLocal } from '../../core/storage/localStorage';
import { vaultStorage as defaultVaultStorage } from '../../core/storage/vaultStorage';
import { getSavedMeters as defaultGetSavedMeters, saveSavedMeters as defaultSaveSavedMeters } from '../../core/storage/meterFleetStorage';
import { intentKey, nextPaymentAttempt, pendingList, type PaymentIntent } from '../../domain/services/paymentIntents';
import { syncOnce } from '../../core/sync/singleFlightOutbox';
import { lifelineEstimator } from '../../domain/services/lifelineEstimator';
import { spendingAnalytics } from '../../domain/services/spendingAnalytics';
import type { PersistedBatchState } from '../../domain/services/batchPlan';
import type { IRechargeRepository } from '../../domain/repositories/IRechargeRepository';
import type {
  AgentMetrics,
  Currency,
  PaymentMethod,
  QueuedTransaction,
  RechargeInput,
  RechargeResult,
  SavedMeter,
  StockAccountItem,
  StoredToken,
  TransactionAuditResult
} from '../../domain/entities/recharge';

export interface RechargeRepositoryDeps {
  hotV3?: typeof defaultHotV3;
  getSession?: typeof defaultGetSession;
  readLocal?: typeof defaultReadLocal;
  updateLocal?: typeof defaultUpdateLocal;
  vaultStorage?: typeof defaultVaultStorage;
  getSavedMeters?: typeof defaultGetSavedMeters;
  saveSavedMeters?: typeof defaultSaveSavedMeters;
  uuid?: () => string;
  now?: () => number;
}

function typeFor(productId: number, productCode?: string): StoredToken['type'] {
  if ([41, 24].includes(productId)) return 'ZESA';
  if ([15, 42].includes(productId)) return 'NYARADZO';
  if ([30, 31, 32, 33, 40].includes(productId)) return 'TELONE';
  if (productId === 35) return 'PIN';
  return productCode || [111, 16, 47].includes(productId) ? 'BUNDLE' : 'AIRTIME';
}

function toVault(result: RechargeResult, input: RechargeInput, queued = false, verifiedNow = false): StoredToken {
  if (!result?.reference || !result.status) throw new Error('The gateway returned no transaction result.');
  const type = typeFor(input.productId, input.productCode);
  const vat = ['ZESA', 'NYARADZO'].includes(type) ? 0 : Math.round((Math.round(input.amount * 100) * 15) / 115) / 100;
  const nowIso = new Date().toISOString();
  return {
    ...result,
    id: result.reference,
    type,
    productId: input.productId,
    target: result.target || input.target,
    receiptNumber: result.receiptNumber || result.reference,
    vatAmount: vat,
    syncStatus: queued ? 'QUEUED_OFFLINE' : 'SYNCED',
    verificationSource: queued ? 'LOCAL_CACHE' : verifiedNow ? 'SERVER_VERIFIED' : result.verificationSource,
    lastVerifiedAt: !queued && (verifiedNow || result.status === 'SUCCESS' || result.status === 'FAILED')
      ? (result.lastVerifiedAt ?? nowIso)
      : result.lastVerifiedAt
  };
}

const outboxKey = (scope: string) => '@hot_recharge_offline_outbox:' + scope;
const draftKey = (scope: string, name: string) => `@hot_recharge_draft:${name}:${scope}`;
const batchStateKey = (scope: string) => '@hot_recharge_batch_state:' + scope;
const railNames: Record<string, PaymentMethod> = {
  ECOCASH: 'EcoCash',
  ONEMONEY: 'OneMoney',
  INNBUCKS: 'InnBucks',
  CARD: 'Card',
  ZIMSWITCH: 'Card',
  WALLET: 'Wallet'
};

export function createRechargeRepository(deps: RechargeRepositoryDeps = {}) {
  const hotV3 = deps.hotV3 ?? defaultHotV3;
  const getSession = deps.getSession ?? defaultGetSession;
  const readLocal = deps.readLocal ?? defaultReadLocal;
  const updateLocal = deps.updateLocal ?? defaultUpdateLocal;
  const vaultStorage = deps.vaultStorage ?? defaultVaultStorage;
  const getSavedMeters = deps.getSavedMeters ?? defaultGetSavedMeters;
  const saveSavedMeters = deps.saveSavedMeters ?? defaultSaveSavedMeters;
  const uuid = deps.uuid ?? randomUUID;
  const now = deps.now ?? Date.now;
  const submissions = new Map<string, Promise<RechargeResult>>();
  type Pending = PaymentIntent | PaymentIntent[] | null;
  const revise = (scope: string, ref: string, change?: Partial<PaymentIntent>) =>
    updateLocal<Pending>(draftKey(scope, 'pending_order'), null, value =>
      pendingList(value).flatMap(row => row.agentReference !== ref ? [row] : change ? [{ ...row, ...change }] : []));

  async function identity() {
    const session = await getSession();
    if (session.signedOut) return 'signed_out';
    if (session.mode === 'preview' || session.user?.id.startsWith('PREVIEW')) return 'preview';
    if (session.user?.id) return 'acct:' + session.user.id;
    return 'preview';
  }

  async function submit(scope: string, payload: RechargeInput & { agentReference: string }, uncertain: boolean) {
    const key = scope + ':' + payload.agentReference;
    const existing = submissions.get(key);
    if (existing) return existing;
    const run = (async (): Promise<RechargeResult> => {
      if (scope !== await identity()) throw new Error('Session changed. Check Vault after signing in.');
      if (uncertain && typeof hotV3.transaction === 'function') {
        try {
          const transaction = await hotV3.transaction(payload.agentReference);
          if (!transaction || (transaction.agentReference && transaction.agentReference !== payload.agentReference)) {
            throw new HttpError('Could not verify the original reference.', 502, null, 'UPSTREAM_UNCERTAIN');
          }
          return transaction;
        } catch (error) {
          // Only an authoritative absence permits the original idempotent submission.
          if (!(error instanceof HttpError && error.status === 404)) {
            if (error instanceof HttpError && ![429, 503].includes(error.status)) {
              throw new HttpError('Unable to confirm the previous payment.', 502, error.retryAfter, 'UPSTREAM_UNCERTAIN');
            }
            throw error;
          }
        }
      }
      if (scope !== await identity()) throw new Error('Session changed. Check Vault after signing in.');
      const active = await getSession();
      if (scope.startsWith('acct:') && active.tokenExpired) {
        throw new HttpError('Sign in to verify the payment.', 401, null);
      }
      const result = await hotV3.recharge(payload);
      if (!result?.status || !result.reference) {
        throw new HttpError('The payment could not be confirmed.', 502, null, 'UPSTREAM_UNCERTAIN');
      }
      return result;
    })();
    submissions.set(key, run);
    try { return await run; }
    finally { submissions.delete(key); }
  }

  async function finish(scope: string, reference: string, result: RechargeResult) {
    await revise(scope, reference, result.status === 'PENDING' ? { uncertain: true } : undefined).catch(() => undefined);
    await updateLocal<QueuedTransaction[]>(outboxKey(scope), [], queue =>
      queue.filter(row => row.id !== reference)).catch(() => undefined);
  }

  async function isSandboxPreview() {
    const scope = await identity();
    return scope === 'preview';
  }

  function withOffline<T>(fetcher: () => Promise<T>, fallback: () => T | Promise<T>) {
    return fetcher().catch((error) => {
      if (!(error instanceof TransportError)) throw error;
      return fallback();
    });
  }

  async function record(scope: string, result: RechargeResult, input: RechargeInput, queued = false): Promise<RechargeResult> {
    const entry = toVault(result, input, queued, !queued);
    let storageSaved = true;
    let storageWarning: string | undefined;
    try {
      await vaultStorage(scope).save(entry);
    } catch {
      storageSaved = false;
      const ref = result.agentReference || result.reference;
      storageWarning = queued ? `Payment unconfirmed. Keep Reference ${ref} and check status before retrying.` :
        `Confirmed on server (Reference ${ref}), but the local offline copy could not be saved on this device. ` +
        `Do NOT pay again — recover your receipt anytime in Vault using Reference ${ref}.`;
    }
    if (result.status === 'FAILED' && !result.collection) {
      throw new Error(result.message || 'The recharge was declined.');
    }
    return {
      ...result,
      receiptNumber: entry.receiptNumber,
      storageSaved,
      storageWarning
    };
  }

  const service = {
    isSandboxPreview,
    async paymentMethods() {
      try { return paymentCapabilities(await hotV3.methods()); }
      catch { return paymentCapabilities(undefined); }
    },

    async getStockAccounts(): Promise<StockAccountItem[]> {
      const scope = await identity();
      if (scope === 'signed_out') return [];
      const key = '@hot_recharge_stock_accounts:' + scope;
      return withOffline(
        async () => {
          const accounts = await hotV3.accounts();
          await updateLocal(key, scope === 'preview' ? DEFAULT_STOCK_ACCOUNTS : [], () => accounts).catch(() => undefined);
          return accounts;
        },
        () => readLocal(key, scope === 'preview' ? DEFAULT_STOCK_ACCOUNTS : [])
      );
    },

    async updateLocalStockAccount(accountTypeId: number, delta: number) {
      const scope = await identity();
      if (scope === 'signed_out') return [];
      const key = '@hot_recharge_stock_accounts:' + scope;
      return updateLocal(key, scope === 'preview' ? DEFAULT_STOCK_ACCOUNTS : [], (accounts) =>
        accounts.map((account) =>
          account.accountTypeId === accountTypeId
            ? { ...account, balance: Math.max(0, Math.round((account.balance + delta) * 100) / 100) }
            : account
        )
      );
    },

    getProducts: () => withOffline(hotV3.products, () => FALLBACK_PRODUCTS),
    getProductStock: (id: number) => withOffline(() => hotV3.stock(id), () => FALLBACK_STOCK_BY_PRODUCT[id] ?? []),
    getBundles: () => withOffline(hotV3.bundles, () => FALLBACK_BUNDLES),
    verifyCustomer: (id: number, target: string) => hotV3.customer(id, target),
    estimateZesaUnits: (amount: number) => withOffline(() => hotV3.estimate(amount), () => lifelineEstimator(amount)),

    async saveDraft<T>(name: string, draft: T) {
      const scope = await identity();
      if (scope === 'signed_out') return;
      await updateLocal<T | null>(draftKey(scope, name), null, () => draft).catch(() => undefined);
    },
    async getDraft<T>(name: string): Promise<T | null> {
      const scope = await identity();
      if (scope === 'signed_out') return null;
      return readLocal<T | null>(draftKey(scope, name), null);
    },

    async recharge(input: RechargeInput) {
      const scope = await identity();
      if (scope === 'signed_out') throw new Error('Sign in required before submitting a recharge.');
      const fingerprint = intentKey(input);
      const pendingKey = draftKey(scope, 'pending_order');
      let prepared: PaymentIntent[] | undefined;
      let uncertain = false;
      const rows = await updateLocal<Pending>(pendingKey, null, current => {
        const intents = pendingList(current);
        const matches = intents.filter(row => input.agentReference
          ? row.agentReference === input.agentReference
          : intentKey(row) === fingerprint);
        if (matches.length > 1) throw new Error('Select the original reference in Vault before retrying.');
        const original = matches[0];
        if (original && intentKey(original) !== fingerprint) throw new Error('Reference belongs to a different order.');
        if (original && (original.nextAttemptAt ?? 0) > now()) {
          throw Object.assign(new HttpError('Please wait until ' + new Date(original.nextAttemptAt!).toISOString() +
            ' before checking this payment.', 429, null), { agentReference: original.agentReference });
        }
        uncertain = !!original && original.uncertain !== false;
        const row: PaymentIntent = {
          ...(original ?? input), agentReference: original?.agentReference || input.agentReference || 'APP-' + uuid(),
          createdAt: original?.createdAt ?? new Date(now()).toISOString(), uncertain: true
        };
        prepared = [row, ...intents.filter(item => item.agentReference !== row.agentReference)];
        return prepared;
      }).catch(error => {
        // A simulated preview can show a receipt-storage warning. A real purchase
        // cannot start without a durable reference to reconcile after interruption.
        if (scope === 'preview' && prepared) return prepared;
        throw error;
      });
      const intent = pendingList(rows)[0];
      const { agentReference } = intent;
      const payload = { ...input, agentReference };
      const result = await submit(scope, payload, uncertain).catch(async error => {
        if (error instanceof HttpError) {
          const paused = error.code === 'PURCHASES_PAUSED';
          const keep = paused || error.status === 401 || error.status === 429 || error.status === 409 || error.status >= 500 || error.retryable;
          const count = intent.retryCount ?? 0;
          const nextAttemptAt = error.retryAfter || error.status === 429 || count > 0
            ? nextPaymentAttempt(error.retryAfter, count, now()) : undefined;
          const changes = { uncertain: uncertain || (!paused && error.status !== 429),
            retryCount: count + 1, lastAttemptAt: now(), nextAttemptAt };
          await revise(scope, agentReference, keep ? changes : undefined).catch(() => undefined);
          await updateLocal<QueuedTransaction[]>(outboxKey(scope), [], queue =>
            queue.flatMap(row => row.id !== agentReference ? [row] :
              keep ? [{ ...row, ...changes, paused, lastError: error.message }] : [])
          ).catch(() => undefined);
          throw Object.assign(error, { agentReference });
        }
        if (!(error instanceof TransportError)) throw error;
        try {
          await updateLocal<QueuedTransaction[]>(outboxKey(scope), [], queue =>
            queue.some(row => row.id === agentReference) ? queue : [...queue, {
              id: agentReference, payload, uncertain: true, createdAt: new Date(now()).toISOString(), retryCount: 0
            }]);
        } catch {
          throw Object.assign(new HttpError('Could not save the queue. Check the payment in Vault.', 502, null, 'UPSTREAM_UNCERTAIN'),
            { agentReference });
        }
        return {
          ...payload, reference: agentReference, status: 'PENDING' as const, syncStatus: 'QUEUED_OFFLINE' as const,
          timestamp: new Date(now()).toISOString(),
          message: 'Payment outcome unknown. Do not pay again. Check Vault using reference ' + agentReference + '.'
        };
      });
      const queued = result.syncStatus === 'QUEUED_OFFLINE';
      if (!queued) await finish(scope, agentReference, result);
      return record(scope, result, input, queued);
    },

    async reserveRecharge(input: RechargeInput) {
      const scope = await identity();
      const agentReference = input.agentReference || 'RES-' + uuid();
      const result = await hotV3.reserve({ ...input, agentReference });
      return record(scope, result, input, false);
    },

    async completeRecharge(reservation: RechargeResult, input: RechargeInput) {
      const scope = await identity();
      return record(scope, await hotV3.complete(reservation.agentReference), input, false);
    },

    async auditTransactionStatus(reference: string): Promise<TransactionAuditResult> {
      const scope = await identity();
      const stored = (await vaultStorage(scope).list().catch(() => [])).find(
        (item) => item.id === reference || item.agentReference === reference
      );
      try {
        const data = await hotV3.transaction(reference);
        if (!data) {
          return {
            item: stored ? { ...stored, verificationSource: 'NOT_FOUND_ON_SERVER' } : undefined,
            verificationSource: 'NOT_FOUND_ON_SERVER',
            lastVerifiedAt: stored?.lastVerifiedAt,
            recoveryHint: `Reference ${reference} was not found on the server. If queued offline, tap Sync Outbox; otherwise share Reference ${reference} with support.`
          };
        }
        const nowIso = new Date().toISOString();
        const item = toVault(
          { ...data, verificationSource: 'SERVER_VERIFIED', lastVerifiedAt: nowIso },
          {
            productId: data.productId ?? stored?.productId ?? 0,
            target: data.target ?? stored?.target ?? '',
            currency: data.currency,
            amount: data.amount
          },
          false,
          true
        );
        await vaultStorage(scope).save(item).catch(() => undefined);
        return {
          item,
          verificationSource: 'SERVER_VERIFIED',
          lastVerifiedAt: nowIso
        };
      } catch (error) {
        if (error instanceof TransportError) {
          return {
            item: stored ? { ...stored, verificationSource: 'LOCAL_CACHE' } : undefined,
            verificationSource: 'LOCAL_CACHE',
            lastVerifiedAt: stored?.lastVerifiedAt,
            recoveryHint: 'Offline cached copy shown. Connect to the network to verify live settlement.'
          };
        }
        if (error instanceof HttpError && error.status === 404) {
          return {
            item: stored ? { ...stored, verificationSource: 'NOT_FOUND_ON_SERVER' } : undefined,
            verificationSource: 'NOT_FOUND_ON_SERVER',
            lastVerifiedAt: stored?.lastVerifiedAt,
            recoveryHint:
              stored?.syncStatus === 'QUEUED_OFFLINE'
                ? `Reference ${reference} is queued. The server has no matching record yet. Check status before retrying.`
                : `Reference ${reference} has no matching server record. Keep this reference and contact support before retrying payment.`
          };
        }
        throw error;
      }
    },

    async checkTransactionStatus(reference: string) {
      const audit = await service.auditTransactionStatus(reference);
      return audit.item;
    },

    async queueOutboxTransaction(payload: QueuedTransaction['payload']) {
      if (!payload.agentReference) throw new Error('An agent reference is required.');
      const scope = await identity();
      if (scope === 'signed_out') throw new Error('Sign in required to queue an offline order.');
      await updateLocal<QueuedTransaction[]>(outboxKey(scope), [], (rows) =>
        rows.some((row) => row.id === payload.agentReference)
          ? rows
          : [...rows, { id: payload.agentReference, payload, createdAt: new Date().toISOString(), retryCount: 0 }]
      );
    },

    async getOutboxQueue() {
      const scope = await identity();
      if (scope === 'signed_out') return [];
      return readLocal<QueuedTransaction[]>(outboxKey(scope), []);
    },

    async syncOfflineOutbox() {
      const scope = await identity();
      const session = await getSession();
      if (scope === 'signed_out') return 0;
      if (scope.startsWith('acct:') && !session.user?.id.startsWith('LOCAL-') && (!session.token || session.tokenExpired)) {
        return 0;
      }
      const startToken = session.token;
      return syncOnce(scope, async () => {
        let synced = 0;
        for (const item of await readLocal<QueuedTransaction[]>(outboxKey(scope), [])) {
          if ((item.nextAttemptAt ?? 0) > now()) continue;
          const latestSession = await getSession();
          if (scope !== (await identity()) || latestSession.token !== startToken || latestSession.tokenExpired) {
            break;
          }
          try {
            if (hotV3.statusOnlyOutbox) {
              // Device queues may predate approval or a change of environment.
              // Background synchronization can retrieve a receipt, never initiate payment.
              let result: RechargeResult;
              try {
                result = await hotV3.transaction(item.id);
              } catch (error) {
                if (error instanceof HttpError && error.status === 401) break;
                if (!(error instanceof HttpError || error instanceof TransportError)) throw error;
                const after = error instanceof HttpError ? error.retryAfter : null;
                await updateLocal<QueuedTransaction[]>(outboxKey(scope), [], queue => queue.map(row =>
                  row.id !== item.id ? row : { ...row, retryCount: row.retryCount + 1, lastAttemptAt: now(),
                    nextAttemptAt: nextPaymentAttempt(after, row.retryCount, now()),
                    lastError: 'Status unconfirmed. Check the reference before making a purchase.' }));
                continue;
              }
              if (result?.agentReference !== item.id || !['SUCCESS', 'FAILED'].includes(result.status)) continue;
              await vaultStorage(scope).save(toVault(result, item.payload, false, true));
              await finish(scope, item.id, result);
              synced++;
              continue;
            }
            const result = await submit(scope, item.payload, item.uncertain === true);
            await finish(scope, item.id, result);
            await vaultStorage(scope).save(toVault(result, item.payload, false, true)).catch(() => undefined);
            synced++;
            continue;
          } catch (error) {
            if (error instanceof HttpError && [400, 403, 422].includes(error.status)) {
              await vaultStorage(scope)
                .save(
                  toVault(
                    {
                      ...item.payload,
                      reference: item.id,
                      agentReference: item.id,
                      status: 'FAILED',
                      timestamp: new Date().toISOString(),
                      message: error.message
                    },
                    item.payload,
                    false,
                    true
                  )
                )
                .catch(() => undefined);
              await revise(scope, item.id);
            } else {
              if (!(error instanceof HttpError || error instanceof TransportError)) throw error;
              const paused = error instanceof HttpError && error.status === 503 &&
                (error.code === 'PURCHASES_PAUSED' || /paused/i.test(error.message));
              const uncertain = item.uncertain === true || (!paused && !(error instanceof HttpError && error.status === 429));
              if (!paused && uncertain && error instanceof HttpError && (error.status === 409 || error.status >= 500)) {
                const verified = await service.auditTransactionStatus(item.id).catch(() => null);
                if (verified?.verificationSource === 'SERVER_VERIFIED' && verified.item) {
                  if (verified.item.status !== 'PENDING') await revise(scope, item.id);
                  await updateLocal<QueuedTransaction[]>(outboxKey(scope), [], queue => queue.filter(row => row.id !== item.id));
                  synced++;
                  continue;
                }
              }
              const after = error instanceof HttpError ? error.retryAfter : null;
              const delay = paused && !after && !item.retryCount ? undefined : nextPaymentAttempt(after, item.retryCount, now());
              const patch = { uncertain, retryCount: item.retryCount + 1, lastAttemptAt: now(), nextAttemptAt: delay };
              await updateLocal<QueuedTransaction[]>(outboxKey(scope), [], queue =>
                queue.map(row => row.id === item.id ? { ...row, ...patch, paused, lastError: error.message } : row));
              await revise(scope, item.id, patch);
              if (error instanceof TransportError || error.status === 401) break;
              continue;
            }
          }
          await updateLocal<QueuedTransaction[]>(outboxKey(scope), [], (queue) => queue.filter((row) => row.id !== item.id));
          synced++;
        }
        return synced;
      });
    },

    async getBatchState(): Promise<PersistedBatchState | null> {
      const scope = await identity();
      if (scope === 'signed_out') return null;
      return readLocal<PersistedBatchState | null>(batchStateKey(scope), null);
    },
    async saveBatchState(state: PersistedBatchState | null) {
      const scope = await identity();
      if (scope === 'signed_out') return;
      await updateLocal<PersistedBatchState | null>(batchStateKey(scope), null, () => state);
    },

    async batchRecharge(meters: { meterNumber: string; customerName: string; amount: number; currency: Currency; agentReference?: string }[]) {
      const results = [];
      for (const meter of meters) {
        results.push(
          await service.recharge({
            productId: meter.currency === 'USD' ? 41 : 24,
            target: meter.meterNumber,
            amount: meter.amount,
            currency: meter.currency,
            agentReference: meter.agentReference
          })
        );
      }
      return results;
    },

    async saveToOfflineVault(item: StoredToken) {
      await vaultStorage(await identity()).save(item);
    },

    async getOfflineVault() {
      return vaultStorage(await identity()).list();
    },

    async refreshVaultFromServer(): Promise<StoredToken[]> {
      const scope = await identity();
      await service.syncOfflineOutbox().catch(() => 0);
      const localList = await vaultStorage(scope).list().catch(() => []);
      try {
        const remote = await hotV3.transactions();
        const nowIso = new Date().toISOString();
        const merged = new Map<string, StoredToken>();
        for (const item of localList) {
          merged.set(item.agentReference || item.id, item);
        }
        for (const row of remote ?? []) {
          const entry = toVault(
            { ...row, verificationSource: 'SERVER_VERIFIED', lastVerifiedAt: nowIso },
            { productId: row.productId, target: row.target, currency: row.currency, amount: row.amount },
            false,
            true
          );
          merged.set(entry.agentReference || entry.id, entry);
          await vaultStorage(scope).save(entry).catch(() => undefined);
        }
        return [...merged.values()].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
      } catch (err) {
        if (err instanceof TransportError) {
          return localList.map((item) => ({ ...item, verificationSource: item.verificationSource ?? 'LOCAL_CACHE' }));
        }
        return localList;
      }
    },

    async getSavedMeters() {
      return getSavedMeters(await identity());
    },
    async saveSavedMeters(items: SavedMeter[]) {
      await saveSavedMeters(await identity(), items);
    },

    async getAnalytics() {
      const scope = await identity();
      if (scope === 'signed_out') {
        return { ...spendingAnalytics([]), isPartialOffline: false, transactionCount: 0 };
      }

      let serverUnavailable = false;
      if (typeof hotV3.analytics === 'function') {
        try {
          const remote = await hotV3.analytics();
          if (remote && typeof remote.totalSpentUsd === 'number') {
            return {
              totalSpentUsd: remote.totalSpentUsd ?? 0,
              totalSpentZig: remote.totalSpentZig ?? 0,
              zesaTotalUsd: remote.zesaTotalUsd ?? 0,
              airtimeTotalUsd: remote.airtimeTotalUsd ?? 0,
              bundlesTotalUsd: remote.bundlesTotalUsd ?? 0,
              monthlySavingsLifeline: remote.monthlySavingsLifeline ?? 0,
              topMeter: remote.topMeter || 'No settled meter purchases',
              teloneTotal: remote.teloneTotal ?? { USD: 0, ZiG: 0 },
              nyaradzoTotal: remote.nyaradzoTotal ?? { USD: 0, ZiG: 0 },
              isPartialOffline: false,
              transactionCount: remote.transactionCount ?? remote.successCount ?? 0
            };
          }
        } catch (err) {
          if (err instanceof TransportError) {
            serverUnavailable = true;
          } else if (!(err instanceof HttpError && err.status === 401)) {
            throw err;
          }
        }
      }

      const stored = await vaultStorage(scope).list();
      if (serverUnavailable) {
        return { ...spendingAnalytics(stored), isPartialOffline: true, transactionCount: stored.length };
      }

      let isPartialOffline = false;
      const rows = await hotV3.transactions().catch((err) => {
        if (err instanceof TransportError) {
          isPartialOffline = true;
          return [];
        }
        throw err;
      });
      const latest = new Map(stored.map((item) => [item.agentReference || item.receiptNumber, item]));
      for (const item of rows ?? []) {
        const entry = toVault(item, { productId: item.productId, target: item.target, currency: item.currency, amount: item.amount }, false, true);
        latest.set(entry.agentReference || entry.receiptNumber, entry);
      }
      const summary = spendingAnalytics([...latest.values()]);
      return { ...summary, isPartialOffline, transactionCount: latest.size };
    },

    async getAgentMetrics(): Promise<AgentMetrics> {
      try {
        const [accounts, metrics] = await Promise.all([hotV3.accounts(), hotV3.agentMetrics()]);
        const usdAcct = accounts.find((item) => item.accountTypeId === 3);
        const zigAcct = accounts.find((item) => item.accountTypeId === 1);
        return {
          isAgentMode: true,
          available: true,
          floatBalanceUsd: typeof usdAcct?.balance === 'number' ? usdAcct.balance : null,
          floatBalanceZig: typeof zigAcct?.balance === 'number' ? zigAcct.balance : null,
          commissionsEarnedUsd: typeof metrics?.commissionsEarnedUsd === 'number' ? metrics.commissionsEarnedUsd : 0,
          commissionsEarnedZig: typeof metrics?.commissionsEarnedZig === 'number' ? metrics.commissionsEarnedZig : 0,
          todaySalesCount: typeof metrics?.todaySalesCount === 'number' ? metrics.todaySalesCount : 0,
          pendingCount: typeof metrics?.pendingCount === 'number' ? metrics.pendingCount : 0,
          tillNumber: metrics?.tillNumber ?? null,
          commissionRates: { airtime: '2.5% on settled sales', zesa: '1.5% on settled sales' }
        };
      } catch (error) {
        if (!(error instanceof TransportError)) throw error;
        return {
          isAgentMode: true,
          available: false,
          floatBalanceUsd: null,
          floatBalanceZig: null,
          commissionsEarnedUsd: null,
          commissionsEarnedZig: null,
          todaySalesCount: null,
          pendingCount: null,
          tillNumber: null,
          commissionRates: { airtime: '2.5% on settled sales', zesa: '1.5% on settled sales' }
        };
      }
    },

    generateFiscalInvoice(payload: {
      transactionId: string;
      receiptNumber: string;
      customerName: string;
      amount: number;
      currency: Currency;
      productDescription?: string;
      productId?: number;
    }) {
      return hotV3.invoice(payload);
    },

    initiateMobilePayment(payload: {
      method: string;
      phone: string;
      amount: number;
      currency: Currency;
      rechargeReference?: string;
      purpose?: 'deposit';
      idempotencyKey?: string;
    }) {
      const method = railNames[payload.method.trim().split(/\s+/)[0].toUpperCase()];
      if (!method) throw new Error('Choose an available payment method.');
      const idempotencyKey = payload.idempotencyKey || (payload.rechargeReference ? `SET-${payload.rechargeReference}` : uuid());
      return hotV3.payment({
        phoneNumber: payload.phone,
        amount: payload.amount,
        currency: payload.currency,
        paymentMethod: method,
        rechargeReference: payload.rechargeReference,
        purpose: payload.purpose,
        idempotencyKey
      });
    }
  };

  return service;
}

export const ApiService = createRechargeRepository();
export const rechargeRepository: IRechargeRepository = ApiService;

import type { Currency, RechargeResult, SavedMeter, TransactionAuditResult } from '../entities/recharge';

export interface ValidatedBatchItemPlan {
  meterId: string;
  meterNumber: string;
  customerName: string;
  amountCents: number;
  currency: Currency;
  productId: number;
}

export interface BatchPlanValidation {
  ok: boolean;
  currency: Currency;
  totalCents: number;
  items: ValidatedBatchItemPlan[];
  errors: Record<string, string>;
}

export interface PersistedBatchItemState extends ValidatedBatchItemPlan {
  agentReference: string;
  status: 'UNSENT' | 'PENDING' | 'SUCCESS' | 'FAILED';
  reference?: string;
  token?: string;
  kwh?: number;
  receiptNumber?: string;
  message?: string;
  storageWarning?: string;
}

export interface PersistedBatchState {
  batchId: string;
  planSignature: string;
  currency: Currency;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
  items: PersistedBatchItemState[];
}

export function buildValidatedBatchPlan(
  meters: SavedMeter[],
  selected: Record<string, boolean>,
  amounts: Record<string, string | undefined>,
  currency: Currency = 'USD'
): BatchPlanValidation {
  const errors: Record<string, string> = {};
  const items: ValidatedBatchItemPlan[] = [];
  const [minCents, maxCents] = currency === 'USD' ? [10, 1_000_000] : [500, 1_000_000_000];
  const productId = currency === 'USD' ? 41 : 24;

  for (const meter of meters) {
    if (!selected[meter.id]) continue;
    const raw = (amounts[meter.id] ?? '').trim();
    const cleanMeter = meter.meterNumber.trim();
    if (!/^\d{11,13}$/.test(cleanMeter)) {
      errors[meter.id] = 'Invalid 11-digit ZESA meter number.';
      continue;
    }
    if (!raw) {
      errors[meter.id] = 'Enter a valid recharge amount (blank amounts are not allowed).';
      continue;
    }
    if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) {
      errors[meter.id] = 'Enter a numeric amount with at most 2 decimal places.';
      continue;
    }
    const cents = Math.round(Number(raw) * 100);
    if (!Number.isSafeInteger(cents) || cents < minCents || cents > maxCents) {
      errors[meter.id] = `Enter an amount between ${(minCents / 100).toFixed(2)} and ${(maxCents / 100).toLocaleString()} ${currency}.`;
      continue;
    }
    items.push({
      meterId: meter.id,
      meterNumber: cleanMeter,
      customerName: meter.nickname ? `${meter.nickname} (${meter.customerName})` : meter.customerName,
      amountCents: cents,
      currency,
      productId
    });
  }

  const totalCents = items.reduce((sum, item) => sum + item.amountCents, 0);
  const ok = items.length > 0 && Object.keys(errors).length === 0;
  return { ok, currency, totalCents, items, errors };
}

function signatureForPlan(plan: BatchPlanValidation): string {
  return plan.items.map((i) => `${i.meterId}:${i.meterNumber}:${i.amountCents}:${i.currency}`).join('|');
}

export async function executeResumableBatch(options: {
  plan: BatchPlanValidation;
  previousBatch: PersistedBatchState | null;
  persist: (state: PersistedBatchState) => Promise<void>;
  checkStatus: (agentReference: string) => Promise<TransactionAuditResult>;
  submitItem: (item: PersistedBatchItemState) => Promise<RechargeResult>;
  makeId?: () => string;
}): Promise<PersistedBatchState> {
  const { plan, previousBatch, persist, checkStatus, submitItem } = options;
  if (!plan.ok) {
    throw new Error('Cannot execute an invalid or incomplete batch plan.');
  }
  const genId = options.makeId ?? (() => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
  const planSig = signatureForPlan(plan);
  const canResume = previousBatch && previousBatch.planSignature === planSig;
  const now = new Date().toISOString();

  const state: PersistedBatchState = canResume
    ? {
        ...previousBatch,
        updatedAt: now,
        items: previousBatch.items.map((item) => ({ ...item }))
      }
    : {
        batchId: 'BATCH-' + genId(),
        planSignature: planSig,
        currency: plan.currency,
        totalCents: plan.totalCents,
        createdAt: now,
        updatedAt: now,
        items: plan.items.map((item, index) => ({
          ...item,
          agentReference: `BCH-${genId()}-${index + 1}`,
          status: 'UNSENT'
        }))
      };

  await persist(state);

  for (const item of state.items) {
    // 1. Never re-submit an already settled purchase
    if (item.status === 'SUCCESS') {
      continue;
    }

    // 2. If a previous attempt left the item PENDING, check upstream status first before any new debit!
    if (item.status === 'PENDING') {
      try {
        const audit = await checkStatus(item.agentReference);
        if (audit.verificationSource === 'SERVER_VERIFIED' && audit.item) {
          if (audit.item.status === 'SUCCESS') {
            item.status = 'SUCCESS';
            item.reference = audit.item.id;
            item.token = audit.item.token;
            item.kwh = audit.item.kwh;
            item.receiptNumber = audit.item.receiptNumber;
            item.message = audit.item.message;
            state.updatedAt = new Date().toISOString();
            await persist(state);
            continue;
          }
          if (audit.item.status === 'FAILED') {
            item.status = 'FAILED';
            item.message = audit.item.message;
          } else {
            // Still genuinely pending upstream — do NOT double-charge!
            item.message = 'Still awaiting upstream settlement confirmation.';
            state.updatedAt = new Date().toISOString();
            await persist(state);
            continue;
          }
        } else if (audit.verificationSource === 'LOCAL_CACHE') {
          // Offline — cannot verify whether previous PENDING request settled; keep PENDING to protect customer
          item.message = 'Connection unavailable to verify previous pending request; holding to prevent duplicate charge.';
          state.updatedAt = new Date().toISOString();
          await persist(state);
          continue;
        }
      } catch {
        // Keep PENDING if status lookup itself cannot rule out an active charge
        continue;
      }
    }

    // 3. If previous attempt definitely FAILED (rejected cleanly), assign a fresh reference for the new attempt
    if (item.status === 'FAILED') {
      item.agentReference = `BCH-${genId()}-R`;
    }

    item.status = 'PENDING';
    state.updatedAt = new Date().toISOString();
    await persist(state);

    try {
      const result = await submitItem(item);
      item.status = result.status === 'SUCCESS' ? 'SUCCESS' : result.status === 'FAILED' ? 'FAILED' : 'PENDING';
      item.reference = result.reference;
      item.token = result.token;
      item.kwh = result.kwh;
      item.receiptNumber = result.receiptNumber;
      item.message = result.message;
      item.storageWarning = result.storageWarning;
    } catch (err: any) {
      const status = typeof err?.status === 'number' ? err.status : undefined;
      if (status && status >= 400 && status < 500 && status !== 408 && status !== 409 && status !== 429) {
        item.status = 'FAILED';
      } else {
        item.status = 'PENDING';
      }
      item.message = err?.message || 'Batch item could not be confirmed.';
    }
    state.updatedAt = new Date().toISOString();
    await persist(state);
  }

  return state;
}

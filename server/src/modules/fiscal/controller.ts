import type { Request } from 'express';
import { randomUUID } from 'node:crypto';
import { statutoryTaxPolicy, accountCurrency } from '../../domain/tariffs/statutoryTaxPolicy';
import { Money } from '../../domain/value-objects/Money';
import { HttpError } from '../../middleware/errorHandler';
import { transactionStockAccount } from '../../services/database';
import { zimraFiscalService } from '../../services/zimraFiscal';
import { AppServices, requestDatabase, requestGateway } from '../serviceContext';

export function issueInvoice(req: Request, services: AppServices) {
  const { transactionId, receiptNumber, customerName, amount, currency, productDescription, taxPayerNumber, productId, accountTypeId } = req.body ?? {};
  const database = requestDatabase(req, services);
  const live = requestGateway(req, services).getAuthStatus().mode === 'LIVE_HOT_V3';
  return database.store.mutate(state => {
    const transaction = state.transactions.find(row => row.userId === req.user?.id
      && (row.id === transactionId || row.agentReference === transactionId || row.receiptNumber === receiptNumber)
      && row.status === 'SUCCESS');
    if (live && !transaction) throw new HttpError(404, 'Successful transaction required to issue a fiscal invoice.');
    const gross = transaction?.amount ?? Number(amount);
    const iso = transaction?.currency ?? currency ?? 'USD';
    const customer = transaction?.customerName ?? customerName;
    if (typeof customer !== 'string' || !customer.trim() || gross <= 0 || !Number.isFinite(gross) || !['USD', 'ZiG'].includes(iso)) {
      throw new HttpError(400, 'Missing or invalid required parameters: amount, customerName');
    }
    const id = transaction?.receiptNumber ?? receiptNumber ?? 'REC-' + randomUUID();
    if (typeof id !== 'string' || !id || id.length > 128) throw new HttpError(400, 'Invalid receipt number.');
    const key = 'receipt:' + id;
    const saved = state.fiscalInvoices[key];
    if (saved) {
      if (saved.owner !== (req.user?.id ?? '')) throw new HttpError(409, 'Receipt number is already in use.');
      return saved.invoice;
    }
    let account = transaction ? transactionStockAccount(transaction) : accountTypeId;
    if (!account && productId) account = transactionStockAccount({ productId: Number(productId), currency: iso });
    try {
      if (account && accountCurrency(account) !== iso) throw new Error('StockAccount and currency must match.');
      statutoryTaxPolicy(Money.minorUnits(gross), account ?? (iso === 'USD' ? 3 : 1));
    } catch (error) {
      throw new HttpError(400, (error as Error).message);
    }
    state.meta.fiscalCounter = (state.meta.fiscalCounter ?? 1042) + 1;
    const invoice = zimraFiscalService.generateFiscalInvoice({
      transactionId: transaction?.id ?? transactionId ?? 'TXN-' + randomUUID(), receiptNumber: id, customerName: customer,
      taxPayerNumber, amount: gross, currency: iso, productDescription: transaction?.productName ?? productDescription ?? 'ZETDC Electricity / Airtime Recharge',
      accountTypeId: account, receiptCounter: state.meta.fiscalCounter
    });
    state.fiscalInvoices[key] = { owner: req.user?.id ?? '', invoice };
    return invoice;
  });
}

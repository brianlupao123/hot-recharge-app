import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import { accountCurrency, statutoryTaxPolicy } from '../../domain/tariffs/statutoryTaxPolicy';
import { Money } from '../../domain/value-objects/Money';
import { HttpError } from '../../middleware/errorHandler';
import { transactionStockAccount } from '../../services/database';
import { zimraFiscalService } from '../../services/zimraFiscal';
import { AppServices, requestDatabase, requestGateway } from '../serviceContext';

export async function issueInvoice(req: Request, services: AppServices) {
  const {
    transactionId,
    receiptNumber,
    customerName,
    amount,
    currency,
    productDescription,
    taxPayerNumber,
    productId,
    accountTypeId
  } = req.body ?? {};
  const live = requestGateway(req, services).getAuthStatus().mode === 'LIVE_HOT_V3';
  const reference = typeof transactionId === 'string' ? transactionId.trim() : '';
  const recNum = typeof receiptNumber === 'string' ? receiptNumber.trim() : '';
  if (recNum.length > 128) throw new HttpError(400, 'Invalid receipt number.');

  const result = await requestDatabase(req, services).issueOrGetFiscalInvoice({
    userId: req.user?.id ?? '',
    canReconcile: Boolean(req.user?.canReconcile),
    reference,
    receiptNumber: recNum || undefined,
    buildInvoice: (transaction, counter) => {
      if (transaction.status !== 'SUCCESS') throw new HttpError(409, 'Fiscal invoices require a settled transaction.');
      const account = transactionStockAccount(transaction);
      return zimraFiscalService.generateFiscalInvoice({
        transactionId: transaction.id,
        receiptNumber: transaction.receiptNumber || transaction.agentReference,
        customerName: transaction.customerName || 'Subscriber',
        taxPayerNumber,
        amount: transaction.amount,
        currency: transaction.currency,
        productDescription: transaction.productName,
        accountTypeId: account,
        receiptCounter: counter
      });
    },
    buildDirectInvoice: live
      ? undefined
      : counter => {
          const gross = Number(amount);
          const iso = currency ?? 'USD';
          if (typeof customerName !== 'string' || !customerName.trim() || gross <= 0 || !Number.isFinite(gross) || !['USD', 'ZiG'].includes(iso)) {
            throw new HttpError(400, 'Missing or invalid required parameters: amount, customerName');
          }
          const id = recNum || 'REC-' + randomUUID();
          let account = accountTypeId;
          if (!account && productId) account = transactionStockAccount({ productId: Number(productId), currency: iso });
          try {
            if (account && accountCurrency(account) !== iso) throw new Error('StockAccount and currency must match.');
            statutoryTaxPolicy(Money.minorUnits(gross), account ?? (iso === 'USD' ? 3 : 1));
          } catch (error) {
            throw new HttpError(400, (error as Error).message);
          }
          return {
            receiptKey: 'receipt:' + id,
            invoice: zimraFiscalService.generateFiscalInvoice({
              transactionId: reference || 'TXN-' + randomUUID(),
              receiptNumber: id,
              customerName,
              taxPayerNumber,
              amount: gross,
              currency: iso,
              productDescription: productDescription ?? 'ZETDC Electricity / Airtime Recharge',
              accountTypeId: account,
              receiptCounter: counter
            })
          };
        }
  });

  if (result.status === 'not_found') throw new HttpError(404, 'Successful transaction required to issue a fiscal invoice.');
  if (result.status === 'forbidden') throw new HttpError(403, 'Not authorized to issue fiscal receipt for this transaction.');
  if (result.status === 'conflict') throw new HttpError(409, 'Receipt number is already in use.');
  return result.invoice;
}

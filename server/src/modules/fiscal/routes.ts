import { Router } from 'express';
import { HttpError, asyncHandler } from '../../middleware/errorHandler';
import { AppServices, requestDatabase } from '../serviceContext';
import { issueInvoice } from './controller';
import { zimraFiscalService } from '../../services/zimraFiscal';

export function fiscalRoutes(services: AppServices) {
  const router = Router();
  router.post('/fiscal/invoice', asyncHandler(async (req, res) => {
    res.json({ success: true, fiscal: await issueInvoice(req, services) });
  }));
  router.get('/fiscal/verify/:receiptNumber', asyncHandler(async (req, res) => {
    const receipt = 'receipt:' + req.params.receiptNumber;
    const record = await requestDatabase(req, services).store.read(state => state.fiscalInvoices[receipt]);
    if (!record) throw new HttpError(404, 'Fiscal receipt not found.');
    const { invoiceNumber, currency, totalAmount, vatRate, vatAmount } = record.invoice;
    res.json({ success: true, valid: zimraFiscalService.verifyIssuedInvoice(record.invoice), receiptNumber: req.params.receiptNumber,
      fiscal: { invoiceNumber, currency, totalAmount, vatRate, vatAmount } });
  }));
  return router;
}

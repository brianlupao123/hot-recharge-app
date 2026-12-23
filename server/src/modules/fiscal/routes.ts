import { Router } from 'express';
import { HttpError, asyncHandler } from '../../middleware/errorHandler';
import { zimraFiscalService } from '../../services/zimraFiscal';
import { AppServices, requestDatabase } from '../serviceContext';
import { issueInvoice } from './controller';

export function fiscalRoutes(services: AppServices) {
  const router = Router();
  if (services.config.restricted) {
    router.use('/fiscal', (_req, _res, next) => next(new HttpError(503,
      'Fiscal issuance and verification are unavailable until the accredited service is connected.')));
  }
  router.post('/fiscal/invoice', asyncHandler(async (req, res) => {
    res.json({ success: true, fiscal: await issueInvoice(req, services) });
  }));
  router.get('/fiscal/verify/:receiptNumber', asyncHandler(async (req, res) => {
    const receipt = 'receipt:' + req.params.receiptNumber;
    const record = await requestDatabase(req, services).getFiscalInvoice(receipt);
    if (!record) throw new HttpError(404, 'Fiscal receipt not found.');
    const { invoiceNumber, currency, totalAmount, vatRate, vatAmount } = record.invoice;
    res.json({
      success: true,
      valid: zimraFiscalService.verifyIssuedInvoice(record.invoice),
      receiptNumber: req.params.receiptNumber,
      fiscal: { invoiceNumber, currency, totalAmount, vatRate, vatAmount }
    });
  }));
  return router;
}

import { Router } from 'express';
import { calculateZesaUnits } from '../../domain/tariffs/zetdcTariffEngine';
import { asyncHandler, HttpError } from '../../middleware/errorHandler';
import { AppServices, requestGateway } from '../serviceContext';

export function customerRoutes(services: AppServices) {
  const router = Router();
  router.get('/customer/:productId/:accountNumber', asyncHandler(async (req, res) => {
    const productId = Number(req.params.productId);
    const accountNumber = req.params.accountNumber.trim();
    if (!Number.isSafeInteger(productId) || productId < 1 || accountNumber.length < 5 || accountNumber.length > 64) {
      throw new HttpError(400, 'Invalid product, account, or meter number.');
    }
    const customer = await requestGateway(req, services).verifyCustomer(productId, accountNumber);
    res.json({ success: true, customer });
  }));
  router.get('/zesa/estimate', (req, res) => {
    const amount = req.query.amount === undefined ? 10 : Number(req.query.amount);
    if (!Number.isFinite(amount) || amount < 0) throw new HttpError(400, 'Invalid estimate amount.');
    res.json({ success: true, amount, ...calculateZesaUnits(amount) });
  });
  return router;
}

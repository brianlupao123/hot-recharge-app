import { Router } from 'express';
import { asyncHandler, HttpError } from '../../middleware/errorHandler';
import { AppServices, requestGateway } from '../serviceContext';

export function accountRoutes(services: AppServices) {
  const router = Router();
  router.get('/account/balance/:accountTypeId?', asyncHandler(async (req, res) => {
    const id = Number(req.params.accountTypeId ?? 0);
    if (![0, 1, 2, 3, 4].includes(id)) throw new HttpError(400, 'Invalid StockAccount type.');
    const gateway = requestGateway(req, services);
    const accounts = await gateway.getStockAccounts(id);
    res.json({ success: true, authStatus: gateway.getAuthStatus(), accounts });
  }));
  return router;
}

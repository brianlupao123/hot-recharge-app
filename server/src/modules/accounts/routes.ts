import { Router } from 'express';
import { asyncHandler, HttpError } from '../../middleware/errorHandler';
import { AppServices, requestGateway } from '../serviceContext';

export function accountRoutes(services: AppServices) {
  const router = Router();
  router.get('/account/balance/:accountTypeId?', asyncHandler(async (req, res) => {
    const id = Number(req.params.accountTypeId ?? 0);
    if (![0, 1, 2, 3, 4].includes(id)) throw new HttpError(400, 'Invalid StockAccount type.');
    const gateway = requestGateway(req, services);
    const balances = await gateway.getStockAccounts(id);
    const accounts = req.user && !services.config.production && gateway.getAuthStatus().mode === 'SANDBOX_FALLBACK'
      ? balances.map(account => account.isUtility ? account : {
          ...account, balance: account.currency === 'USD' ? req.user!.walletBalanceUsd : req.user!.walletBalanceZig
        })
      : balances;
    res.json({ success: true, authStatus: gateway.getAuthStatus(), accounts });
  }));
  return router;
}

import { Router } from 'express';
import { asyncHandler, HttpError } from '../../middleware/errorHandler';
import { AppServices, isLiveOperator, requestGateway } from '../serviceContext';

export function accountRoutes(services: AppServices) {
  const router = Router();
  router.get('/account/balance/:accountTypeId?', asyncHandler(async (req, res) => {
    const id = Number(req.params.accountTypeId ?? 0);
    if (![0, 1, 2, 3, 4].includes(id)) throw new HttpError(400, 'Invalid StockAccount type.');
    const serverIsLive = services.config.production || services.liveGateway.getAuthStatus().mode === 'LIVE_HOT_V3';
    const isOperator = isLiveOperator(req, services);
    const gateway = requestGateway(req, services);
    const balances = await gateway.getStockAccounts(id);

    let accounts = balances;
    let balanceSource: 'CUSTOMER_WALLET' | 'HOT_OPERATOR_FLOAT' | 'SANDBOX_PREVIEW' =
      serverIsLive && isOperator ? 'HOT_OPERATOR_FLOAT' : 'SANDBOX_PREVIEW';

    if (req.user && serverIsLive && !isOperator) {
      const userBalances = req.user.stockBalances ?? [req.user.walletBalanceZig, 0, req.user.walletBalanceUsd, 0];
      balanceSource = 'CUSTOMER_WALLET';
      accounts = balances.map(account => ({
        ...account,
        balance: Number(userBalances[account.accountTypeId - 1] ?? 0)
      }));
    } else if (req.user && !serverIsLive) {
      balanceSource = 'SANDBOX_PREVIEW';
      accounts = balances.map(account =>
        account.isUtility
          ? account
          : {
              ...account,
              balance: account.currency === 'USD' ? req.user!.walletBalanceUsd : req.user!.walletBalanceZig
            }
      );
    }

    res.json({ success: true, balanceSource, authStatus: gateway.getAuthStatus(), accounts });
  }));
  return router;
}

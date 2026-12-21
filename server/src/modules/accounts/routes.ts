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
    if (services.config.restricted) {
      if (!req.user) throw new HttpError(401, 'Sign in to see your wallet.');
      const accounts = ([1, 2, 3, 4] as const).filter(n => !id || id === n).map(n => ({
        accountTypeId: n, currency: n < 3 ? 'ZiG' : 'USD', isUtility: n === 2 || n === 4,
        taxRule: 'Customer wallet', name: n < 3 ? 'ZiG wallet' : 'USD wallet',
        balance: n === 1 ? req.user!.walletBalanceZig : n === 3 ? req.user!.walletBalanceUsd : 0
      }));
      res.json({ success: true, balanceSource: 'CUSTOMER_WALLET', accounts });
      return;
    }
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

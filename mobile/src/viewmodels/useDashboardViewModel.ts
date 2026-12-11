import { useState, useEffect, useCallback } from 'react';
import { ApiService } from '../data/repositories/rechargeRepository';
import type { StoredToken } from '../domain/entities/recharge';
import { usePaymentFlow } from './usePaymentFlow';
import { useAuth } from '../context/AuthContext';
import { useWallet } from '../context/WalletContext';

export function useDashboardViewModel() {
  const { user } = useAuth();
  const { currency, toggleCurrency, balanceUsd, balanceZig, stockAccounts, refreshStockAccounts } = useWallet();
  const [vaultItems, setVaultItems] = useState<StoredToken[]>([]);
  const [productsCount, setProductsCount] = useState<number>(12);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboardData = useCallback(async () => {
    const [items, products] = await Promise.all([
      ApiService.getOfflineVault(),
      ApiService.getProducts(),
      refreshStockAccounts()
    ]);
    setVaultItems(items);
    if (Array.isArray(products)) {
      setProductsCount(products.length);
    }
  }, [refreshStockAccounts]);

  useEffect(() => {
    void loadDashboardData().catch(() => undefined);
  }, [loadDashboardData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await loadDashboardData(); } finally { setRefreshing(false); }
  }, [loadDashboardData]);

  const payment = usePaymentFlow(() => { void loadDashboardData().catch(() => undefined); });
  const runQuickZesaRecharge = () => payment.start({ target: '04192837461', amount: 20, currency: 'USD',
    paymentMethod: 'EcoCash', isZesa: true, phone: user?.phone });
  const runQuickAirtimeRecharge = () => {
    if (!user?.phone) return;
    void payment.start({ target: user.phone, amount: 5, currency: 'USD', paymentMethod: 'OneMoney', isZesa: false, phone: user.phone });
  };

  return {
    user,
    payment,
    runQuickZesaRecharge,
    runQuickAirtimeRecharge,
    currency,
    toggleCurrency,
    balanceUsd,
    balanceZig,
    stockAccounts,
    vaultItems,
    productsCount,
    refreshing,
    onRefresh,
    reloadVault: loadDashboardData
  };
}

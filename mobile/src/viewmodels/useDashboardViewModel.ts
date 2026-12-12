import { useDebitReview } from './useDebitReview';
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

  const debit = useDebitReview();
  const payment = usePaymentFlow(() => { void loadDashboardData().catch(() => undefined); });
  const runQuickZesaRecharge = async () => {
    const order = { target: '04192837461', amount: 20, currency: 'USD' as const, paymentMethod: 'EcoCash', isZesa: true, phone: user?.phone };
    const verified = await ApiService.verifyCustomer(41, order.target).catch(() => undefined);
    debit.open({ ...order, recipient: verified?.isValid ? verified.customerName : undefined, service: 'ZETDC prepaid electricity', productId: 41 }, () => { void payment.start(order); });
  };
  const runQuickAirtimeRecharge = () => {
    if (!user?.phone) return;
    const order = { target: user.phone, amount: 5, currency: 'USD' as const, paymentMethod: 'OneMoney', isZesa: false, phone: user.phone };
    debit.open({ ...order, service: 'Universal airtime', productId: 100, recipient: user.name }, () => { void payment.start(order); });
  };

  return {
    user,
    payment,
    debit,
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

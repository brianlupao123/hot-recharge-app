import { useState, useEffect, useCallback } from 'react';
import { ApiService } from '../data/repositories/rechargeRepository';
import type { StoredToken } from '../domain/entities/recharge';
import { useAuth } from '../context/AuthContext';
import { useWallet } from '../context/WalletContext';

export function useDashboardViewModel() {
  const { user } = useAuth();
  const { currency, toggleCurrency, balanceUsd, balanceZig, stockAccounts, refreshStockAccounts } = useWallet();
  const [vaultItems, setVaultItems] = useState<StoredToken[]>([]);
  const [productsCount, setProductsCount] = useState<number>(0);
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
    try {
      await loadDashboardData();
    } finally {
      setRefreshing(false);
    }
  }, [loadDashboardData]);

  return {
    user,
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

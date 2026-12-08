import { useState, useEffect, useCallback } from 'react';
import { ApiService, StoredToken } from '../services/api';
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
    loadDashboardData();
  }, [loadDashboardData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadDashboardData();
    setRefreshing(false);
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

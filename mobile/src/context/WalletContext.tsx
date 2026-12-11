import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { CurrencyType, StockAccountBalance } from '../types';
import { useAuth } from './AuthContext';
import { ApiService } from '../data/repositories/rechargeRepository';

interface WalletContextType {
  currency: CurrencyType;
  setCurrency: (c: CurrencyType) => void;
  toggleCurrency: () => void;
  balanceUsd: number;
  balanceZig: number;
  stockAccounts: StockAccountBalance[];
  refreshStockAccounts: () => Promise<void>;
  activeBalance: number;
  deductBalance: (amount: number, curr: CurrencyType, isUtility?: boolean) => boolean;
  deposit: (amount: number, curr: CurrencyType, isUtility?: boolean) => void;
}

const WalletContext = createContext<WalletContextType | undefined>(undefined);

const INITIAL_STOCK_ACCOUNTS: StockAccountBalance[] = [
  { accountTypeId: 1, name: 'ZiG', balance: 2850.00, currency: 'ZiG', isUtility: false, taxRule: 'Standard 15% VAT / Airtime & Bundles' },
  { accountTypeId: 2, name: 'ZiG Utility', balance: 18500.00, currency: 'ZiG', isUtility: true, taxRule: '0% VAT / IMTT Utility (ZETDC, Nyaradzo)' },
  { accountTypeId: 3, name: 'USD', balance: 142.50, currency: 'USD', isUtility: false, taxRule: 'Standard 15% VAT / Airtime, Bundles & TelOne' },
  { accountTypeId: 4, name: 'USD Utility', balance: 95.00, currency: 'USD', isUtility: true, taxRule: '0% VAT / IMTT Utility (ZETDC USD)' }
];

export function WalletProvider({ children }: { children: ReactNode }) {
  const { user, refreshUser } = useAuth();
  const [currency, setCurrency] = useState<CurrencyType>('USD');
  const [balanceUsd, setBalanceUsd] = useState<number>(user?.walletBalanceUsd ?? 142.50);
  const [balanceZig, setBalanceZig] = useState<number>(user?.walletBalanceZig ?? 2850.00);
  const [stockAccounts, setStockAccounts] = useState<StockAccountBalance[]>(INITIAL_STOCK_ACCOUNTS);

  const refreshStockAccounts = useCallback(async () => {
    try {
      const list = await ApiService.getStockAccounts();
      setStockAccounts(list);
    } catch {}
  }, []);

  useEffect(() => {
    void refreshStockAccounts();
  }, [user?.id, refreshStockAccounts]);

  useEffect(() => {
    if (user) {
      setBalanceUsd(user.walletBalanceUsd);
      setBalanceZig(user.walletBalanceZig);
    }
  }, [user]);

  const toggleCurrency = () => {
    setCurrency((prev) => (prev === 'USD' ? 'ZiG' : 'USD'));
  };

  const deductBalance = (amount: number, curr: CurrencyType, isUtility = false): boolean => {
    const targetAccountId = curr === 'USD' ? (isUtility ? 4 : 3) : (isUtility ? 2 : 1);
    ApiService.updateLocalStockAccount(targetAccountId, -amount).then(setStockAccounts).catch(() => {});

    if (curr === 'USD') {
      if (balanceUsd < amount && !isUtility) return false;
      setBalanceUsd((prev) => Math.max(0, parseFloat((prev - amount).toFixed(2))));
    } else {
      if (balanceZig < amount && !isUtility) return false;
      setBalanceZig((prev) => Math.max(0, parseFloat((prev - amount).toFixed(2))));
    }
    void refreshUser().catch(() => undefined);
    return true;
  };

  const deposit = (amount: number, curr: CurrencyType, isUtility = false) => {
    const targetAccountId = curr === 'USD' ? (isUtility ? 4 : 3) : (isUtility ? 2 : 1);
    ApiService.updateLocalStockAccount(targetAccountId, amount).then(setStockAccounts).catch(() => {});

    if (curr === 'USD') {
      setBalanceUsd((prev) => parseFloat((prev + amount).toFixed(2)));
    } else {
      setBalanceZig((prev) => parseFloat((prev + amount).toFixed(2)));
    }
    void refreshUser().catch(() => undefined);
  };

  const activeBalance = currency === 'USD' ? balanceUsd : balanceZig;

  return (
    <WalletContext.Provider
      value={{
        currency,
        setCurrency,
        toggleCurrency,
        balanceUsd,
        balanceZig,
        stockAccounts,
        refreshStockAccounts,
        activeBalance,
        deductBalance,
        deposit
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletContextType {
  const context = useContext(WalletContext);
  if (!context) {
    throw new Error('useWallet must be used within a WalletProvider');
  }
  return context;
}

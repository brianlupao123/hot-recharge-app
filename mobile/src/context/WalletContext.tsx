import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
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

export function WalletProvider({ children }: { children: ReactNode }) {
  const { user, refreshUser } = useAuth();
  const [currency, setCurrency] = useState<CurrencyType>('USD');
  const [balanceUsd, setBalanceUsd] = useState<number>(user?.walletBalanceUsd ?? 0);
  const [balanceZig, setBalanceZig] = useState<number>(user?.walletBalanceZig ?? 0);
  const [stockAccounts, setStockAccounts] = useState<StockAccountBalance[]>([]);

  const requestNumber = useRef(0);
  const refreshStockAccounts = useCallback(async () => {
    const ticket = ++requestNumber.current;
    if (!user) {
      setStockAccounts([]);
      return;
    }
    try {
      const list = await ApiService.getStockAccounts();
      if (ticket !== requestNumber.current) return;
      setStockAccounts(list);
      const usd = list.find(row => row.accountTypeId === 3);
      const zig = list.find(row => row.accountTypeId === 1);
      if (usd) setBalanceUsd(usd.balance);
      if (zig) setBalanceZig(zig.balance);
    } catch {}
  }, [user]);

  useEffect(() => {
    if (!user) {
      setBalanceUsd(0);
      setBalanceZig(0);
      setStockAccounts([]);
      return;
    }
    void refreshStockAccounts();
    return () => { requestNumber.current++; };
  }, [user, refreshStockAccounts]);

  useEffect(() => {
    if (user) {
      setBalanceUsd(user.walletBalanceUsd);
      setBalanceZig(user.walletBalanceZig);
    } else {
      setBalanceUsd(0);
      setBalanceZig(0);
      setStockAccounts([]);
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

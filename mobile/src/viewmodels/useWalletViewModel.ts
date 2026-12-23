import { usePaymentMethods } from './usePaymentMethods';
import { ApiService } from '../data/repositories/rechargeRepository';
import { useState } from 'react';
import { Alert } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useWallet } from '../context/WalletContext';

/**
 * MVVM ViewModel for 4-StockAccount Multi-Currency Treasury Wallet
 */
export function useWalletViewModel(onSignedOut?: () => void) {
  const { user, logout, refreshUser } = useAuth();
  const {
    balanceUsd,
    balanceZig,
    stockAccounts,
    refreshStockAccounts,
    currency,
    setCurrency
  } = useWallet();

  const [depositAmount, setDepositAmount] = useState('25');
  const capabilities = usePaymentMethods();
  const deposits = capabilities.methods.filter(method => method !== 'Wallet');
  const [choice, setPaymentRail] = useState('EcoCash');
  const paymentRail = deposits.find(method => method === choice) ?? deposits[0] ?? '';
  const [loading, setLoading] = useState(false);

  const handleDeposit = async () => {
    if (loading) return;
    if (!paymentRail) return;
    const num = Number(depositAmount);
    if (isNaN(num) || num <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid deposit amount.');
      return;
    }

    if (!user?.phone) {
      Alert.alert('Phone number required', 'Sign in to add funds using your mobile number.');
      return;
    }
    setLoading(true);
    try {
      const latest = await ApiService.paymentMethods();
      if (!latest.methods.includes(paymentRail)) {
        capabilities.refresh();
        Alert.alert('Deposit unavailable', latest.message);
        return;
      }
      const payment = await ApiService.initiateMobilePayment({ method: paymentRail, phone: user.phone,
        amount: num, currency, purpose: 'deposit' });
      await Promise.all([refreshUser(), refreshStockAccounts()]);
      Alert.alert(payment.status === 'SUCCESS' ? 'Deposit confirmed' : payment.status === 'FAILED' ? 'Deposit declined' : 'Deposit pending',
        payment.message || 'Check your wallet for the latest balance.');
    } catch (error) {
      Alert.alert('Deposit', error instanceof Error ? error.message : 'The deposit could not be submitted.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of your account?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await logout();
          onSignedOut?.();
        }
      }
    ]);
  };

  return {
    user,
    balanceUsd,
    balanceZig,
    stockAccounts,
    refreshStockAccounts,
    currency,
    setCurrency,
    capabilities,
    deposits,
    depositAmount,
    setDepositAmount,
    paymentRail,
    setPaymentRail,
    loading,
    handleDeposit,
    handleSignOut
  };
}

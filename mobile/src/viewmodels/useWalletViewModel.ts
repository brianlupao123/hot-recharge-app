import { useState } from 'react';
import { Alert } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useWallet } from '../context/WalletContext';

/**
 * MVVM ViewModel for 4-StockAccount Multi-Currency Treasury Wallet
 */
export function useWalletViewModel(onSignedOut?: () => void) {
  const { user, logout } = useAuth();
  const {
    balanceUsd,
    balanceZig,
    stockAccounts,
    refreshStockAccounts,
    currency,
    setCurrency,
    deposit
  } = useWallet();

  const [depositAmount, setDepositAmount] = useState('25');
  const [paymentRail, setPaymentRail] = useState('EcoCash');
  const [loading, setLoading] = useState(false);

  const handleDeposit = () => {
    const num = parseFloat(depositAmount);
    if (isNaN(num) || num <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid deposit amount.');
      return;
    }

    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      deposit(num, currency);
      Alert.alert(
        'Deposit Confirmed! 💳',
        `An approval prompt for ${currency === 'USD' ? `$${num.toFixed(2)}` : `${num.toFixed(2)} ZiG`} was processed via ${paymentRail}.\nYour StockAccount balance has been updated.`
      );
    }, 800);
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
    depositAmount,
    setDepositAmount,
    paymentRail,
    setPaymentRail,
    loading,
    handleDeposit,
    handleSignOut
  };
}

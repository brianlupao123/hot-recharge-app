import { useDebitReview } from './useDebitReview';
import { rechargeProblems } from '../domain/validation/rechargeFormModel';
import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import { ApiService } from '../data/repositories/rechargeRepository';
import { useWallet } from '../context/WalletContext';

export type UtilityProvider = 'TELONE' | 'NYARADZO';

export function useUtilitiesViewModel(initialProvider?: UtilityProvider) {
  const debit = useDebitReview();
  const { currency, toggleCurrency, refreshStockAccounts } = useWallet();
  const [provider, setProvider] = useState<UtilityProvider>(initialProvider || 'TELONE');
  const [accountNumber, setAccountNumber] = useState(
    initialProvider === 'NYARADZO' ? 'NYR-884920' : '0242700123'
  );
  const [notifyNumber, setNotifyNumber] = useState('0784529134');
  const [amount, setAmount] = useState(initialProvider === 'NYARADZO' ? '50' : '15');
  const [telonePackages, setTelonePackages] = useState<any[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>('101');
  const [customerInfo, setCustomerInfo] = useState<any>(null);
  const [verifying, setVerifying] = useState(false);
  const [loading, setLoading] = useState(false);

  const switchProvider = (next: UtilityProvider) => {
    setProvider(next);
    setCustomerInfo(null);
    if (next === 'NYARADZO') {
      setAccountNumber('NYR-884920');
      setAmount('50');
    } else {
      setAccountNumber('0242700123');
      setAmount('15');
    }
  };

  const loadTeloneCatalog = useCallback(async () => {
    const productId = currency === 'USD' ? 40 : 31;
    const stock = await ApiService.getProductStock(productId);
    setTelonePackages(stock);
    if (stock.length > 0) {
      setSelectedCode(String(stock[0].productCode));
      setAmount(String(stock[0].amount));
    }
  }, [currency]);

  useEffect(() => {
    if (provider === 'TELONE') {
      void loadTeloneCatalog().catch(() => undefined);
    }
  }, [provider, loadTeloneCatalog]);

  const verifyAccount = async () => {
    if (!accountNumber || accountNumber.length < 5) {
      Alert.alert('Validation', 'Please enter a valid account or policy number.');
      return;
    }
    setVerifying(true);
    try {
      const productId = provider === 'NYARADZO' ? (currency === 'USD' ? 42 : 15) : currency === 'USD' ? 40 : 31;
      const res = await ApiService.verifyCustomer(productId, accountNumber);
      setCustomerInfo(res);
    } catch (error) {
      Alert.alert('Account lookup', error instanceof Error ? error.message : 'The account could not be verified.');
    } finally {
      setVerifying(false);
    }
  };

  const submitPayment = async () => {
    const numAmount = parseFloat(amount);
    if (!accountNumber || isNaN(numAmount) || numAmount <= 0) {
      Alert.alert('Invalid Input', 'Enter a valid account/policy number and amount.');
      return;
    }

    const isNyaradzo = provider === 'NYARADZO';
    const productId = isNyaradzo ? (currency === 'USD' ? 42 : 15) : currency === 'USD' ? 40 : 31;
    const payCurrency = currency;

    const problems = rechargeProblems({ target: accountNumber, amount, currency: payCurrency, productId });
    debit.setProblems(problems);
    if (problems.target || problems.amount) {
      Alert.alert('Check the recharge details', problems.target || problems.amount);
      return;
    }
    debit.open({ service: isNyaradzo ? 'Nyaradzo policy' : 'TelOne', productId, target: accountNumber.trim(), amount: numAmount, currency: payCurrency, recipient: customerInfo?.isValid && customerInfo.accountNumber === accountNumber.trim() ? customerInfo.customerName : undefined }, () => {
      void (async () => {
        setLoading(true);
        try {
          const res = await ApiService.recharge({
            productId,
            target: accountNumber.trim(),
            amount: numAmount,
            currency: payCurrency,
            productCode: isNyaradzo ? undefined : selectedCode,
            notifyNumber: notifyNumber.trim() || '0784529134'
          });
          if (res.status !== 'SUCCESS') {
            Alert.alert('Confirmation pending', res.message || 'Check the Vault for the latest status.');
            return;
          }

          void refreshStockAccounts();

          Alert.alert(
            `${isNyaradzo ? 'Nyaradzo Policy Paid' : 'TelOne Credited'} ✅`,
            `${res.message}\nReference: ${res.reference}\nReceipt: ${res.receiptNumber}`
          );
        } catch (err: any) {
          Alert.alert('Payment Failed', err?.message || 'Unable to process utility payment.');
        } finally {
          setLoading(false);
        }
      })();
    });

  };

  return {
    debit,
    provider,
    switchProvider,
    currency,
    toggleCurrency,
    accountNumber,
    setAccountNumber,
    notifyNumber,
    setNotifyNumber,
    amount,
    setAmount,
    telonePackages,
    selectedCode,
    setSelectedCode,
    customerInfo,
    verifying,
    loading,
    verifyAccount,
    submitPayment
  };
}

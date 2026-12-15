import { useDebitReview } from './useDebitReview';
import { rechargeProblems } from '../domain/validation/rechargeFormModel';
import { createVerificationTracker, type VerifiedRecipientRecord } from '../domain/services/verificationTracker';
import { classifyPurchaseOutcome } from '../domain/services/purchaseOutcome';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Alert } from 'react-native';
import { ApiService } from '../data/repositories/rechargeRepository';
import { useWallet } from '../context/WalletContext';

export type UtilityProvider = 'TELONE' | 'NYARADZO';

export function useUtilitiesViewModel(initialProvider?: UtilityProvider) {
  const debit = useDebitReview();
  const trackerRef = useRef(createVerificationTracker());
  const { currency, toggleCurrency: walletToggleCurrency, refreshStockAccounts } = useWallet();
  const [isSandbox, setIsSandbox] = useState(false);
  const [provider, setProvider] = useState<UtilityProvider>(initialProvider || 'TELONE');
  const [accountNumber, setAccountNumberState] = useState('');
  const [notifyNumber, setNotifyNumberState] = useState('');
  const [amount, setAmountState] = useState('');
  const [telonePackages, setTelonePackages] = useState<any[]>([]);
  const [selectedCode, setSelectedCodeState] = useState<string>('');
  const [customerInfo, setCustomerInfo] = useState<VerifiedRecipientRecord | null>(null);
  const [verificationUnavailable, setVerificationUnavailable] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    ApiService.isSandboxPreview().then(setIsSandbox).catch(() => setIsSandbox(false));
  }, []);

  const currentProductId =
    provider === 'NYARADZO' ? (currency === 'USD' ? 42 : 15) : currency === 'USD' ? 40 : 31;

  const invalidateVerification = () => {
    debit.cancel();
    trackerRef.current.invalidate();
    setCustomerInfo(null);
    setVerificationUnavailable(null);
  };

  const toggleCurrency = () => {
    invalidateVerification();
    walletToggleCurrency();
  };

  const switchProvider = (next: UtilityProvider) => {
    invalidateVerification();
    setProvider(next);
    setAccountNumberState('');
    setAmountState('');
  };

  const setAccountNumber = (val: string) => {
    invalidateVerification();
    setAccountNumberState(val);
  };

  const setNotifyNumber = (val: string) => {
    debit.cancel();
    setNotifyNumberState(val.replace(/[^0-9+]/g, ''));
  };

  const setAmount = (val: string) => {
    debit.cancel();
    setAmountState(val);
  };

  const setSelectedCode = (code: string) => {
    debit.cancel();
    setSelectedCodeState(code);
  };

  const loadTeloneCatalog = useCallback(async () => {
    const productId = currency === 'USD' ? 40 : 31;
    const stock = await ApiService.getProductStock(productId);
    setTelonePackages(stock);
    if (stock.length > 0) {
      setSelectedCodeState(String(stock[0].productCode));
      setAmountState(String(stock[0].amount));
    }
  }, [currency]);

  useEffect(() => {
    if (provider === 'TELONE') {
      void loadTeloneCatalog().catch(() => undefined);
    }
  }, [provider, loadTeloneCatalog]);

  const verifyAccount = async () => {
    const clean = accountNumber.trim();
    if (!clean || clean.length < 5) {
      Alert.alert('Validation', 'Please enter a valid account or policy number.');
      return;
    }
    const reqId = trackerRef.current.begin({ productId: currentProductId, target: clean, currency });
    setCustomerInfo(null);
    setVerificationUnavailable(null);
    setVerifying(true);
    try {
      const res = await ApiService.verifyCustomer(currentProductId, clean);
      if (trackerRef.current.accept(reqId, res)) {
        setCustomerInfo(trackerRef.current.current());
      }
    } catch (error: any) {
      const msg = error instanceof Error ? error.message : 'The account could not be verified.';
      setVerificationUnavailable(msg);
      Alert.alert('Account lookup unavailable', msg);
    } finally {
      setVerifying(false);
    }
  };

  const submitPayment = async () => {
    const cleanAccount = accountNumber.trim();
    const cleanNotify = notifyNumber.trim();
    const numAmount = Number(amount);

    const problems = rechargeProblems({ target: cleanAccount, amount, currency, productId: currentProductId });
    debit.setProblems(problems);
    if (problems.target || problems.amount) {
      Alert.alert('Check the recharge details', problems.target || problems.amount);
      return;
    }
    if (!/^(?:0|\+263)7\d{8}$/.test(cleanNotify)) {
      Alert.alert('SMS Receipt Phone Required', 'Enter a valid Zimbabwean mobile number to receive the payment SMS confirmation.');
      return;
    }

    if (verificationUnavailable) {
      await ApiService.saveDraft('utilities', {
        provider,
        accountNumber: cleanAccount,
        notifyNumber: cleanNotify,
        amount,
        currency,
        savedAt: new Date().toISOString()
      });
      Alert.alert(
        'Verification Unavailable — Draft Saved',
        `${verificationUnavailable}\n\nYour utility payment details were saved as a draft. Payment is blocked until the account holder can be verified.`
      );
      return;
    }

    if (!trackerRef.current.matches({ productId: currentProductId, target: cleanAccount, currency }) || !customerInfo?.isValid) {
      Alert.alert(
        'Account Verification Required',
        customerInfo && !customerInfo.isValid
          ? customerInfo.customerName || 'Account number was rejected by verification.'
          : 'Tap Verify Account first to confirm the registered holder before paying.'
      );
      return;
    }

    const isNyaradzo = provider === 'NYARADZO';
    const paymentMethod = isNyaradzo
      ? currency === 'USD'
        ? 'Wallet (StockAccount #4 USD Utility)'
        : 'Wallet (StockAccount #2 ZiG Utility)'
      : currency === 'USD'
      ? 'Wallet (StockAccount #3 USD)'
      : 'Wallet (StockAccount #1 ZiG)';

    debit.open(
      {
        service: isNyaradzo ? 'Nyaradzo policy' : 'TelOne',
        productId: currentProductId,
        target: cleanAccount,
        amount: numAmount,
        currency,
        paymentMethod,
        recipient: customerInfo.customerName
      },
      () => {
        void (async () => {
          setLoading(true);
          try {
            const res = await ApiService.recharge({
              productId: currentProductId,
              target: cleanAccount,
              amount: numAmount,
              currency,
              productCode: isNyaradzo ? undefined : selectedCode,
              notifyNumber: cleanNotify
            });
            const outcome = classifyPurchaseOutcome(res, currentProductId);
            const warnSuffix = outcome.storageWarning ? `\n\nStorage Notice: ${outcome.storageWarning}` : '';

            if (outcome.kind !== 'DELIVERED') {
              Alert.alert(outcome.headline, `${outcome.detail}${warnSuffix}`);
              return;
            }

            void refreshStockAccounts();
            Alert.alert(
              `${isNyaradzo ? 'Nyaradzo Policy Paid' : 'TelOne Credited'}`,
              `${res.message || outcome.detail}\nReference: ${outcome.reference}\nReceipt: ${res.receiptNumber}${warnSuffix}`
            );
          } catch (err: any) {
            Alert.alert('Payment Declined', err?.message || 'Unable to process utility payment.');
          } finally {
            setLoading(false);
          }
        })();
      }
    );
  };

  return {
    isSandbox,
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
    verificationUnavailable,
    verifying,
    loading,
    verifyAccount,
    submitPayment
  };
}

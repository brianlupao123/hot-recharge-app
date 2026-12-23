import { usePaymentMethods } from './usePaymentMethods';
import { useDebitReview } from './useDebitReview';
import { rechargeProblems } from '../domain/validation/rechargeFormModel';
import { createVerificationTracker, type VerifiedRecipientRecord } from '../domain/services/verificationTracker';
import { formatUnitsLabel } from '../domain/services/purchaseOutcome';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Alert, Clipboard, Platform, Share } from 'react-native';
import { ApiService } from '../data/repositories/rechargeRepository';
import { useWallet } from '../context/WalletContext';
import { useAuth } from '../context/AuthContext';
import { usePaymentFlow } from './usePaymentFlow';
import { lifelineEstimator } from '../domain/services/lifelineEstimator';
import type { PaymentRailType } from '../domain/entities/recharge';

/**
 * MVVM ViewModel for ZETDC / ZESA Prepaid Electricity (ProductID 41 USD & ProductID 24 ZiG)
 */
export function useZesaViewModel(initialMeter?: string) {
  const debit = useDebitReview();
  const capabilities = usePaymentMethods();
  const trackerRef = useRef(createVerificationTracker());
  const { currency, toggleCurrency: walletToggleCurrency, refreshStockAccounts } = useWallet();
  const [isSandbox, setIsSandbox] = useState(false);
  const [meterNumber, setMeterNumberState] = useState(initialMeter || '');
  const [customerInfo, setCustomerInfo] = useState<VerifiedRecipientRecord | null>(null);
  const [verificationUnavailable, setVerificationUnavailable] = useState<string | null>(null);
  const [amount, setAmountState] = useState('');
  const [validating, setValidating] = useState(false);
  const [paymentMethod, setPaymentMethodState] = useState<PaymentRailType>('Wallet');
  const [tokenResult, setTokenResult] = useState<any>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [scannerVisible, setScannerVisible] = useState(false);
  const { user } = useAuth();

  const payment = usePaymentFlow((result) => {
    setTokenResult(result);
    setModalVisible(true);
    void refreshStockAccounts();
  });

  useEffect(() => {
    ApiService.isSandboxPreview().then(setIsSandbox).catch(() => setIsSandbox(false));
  }, []);

  const productId = currency === 'USD' ? 41 : 24;

  const verifyMeter = useCallback(
    async (meter: string) => {
      const clean = meter.trim();
      if (clean.length < 10) {
        trackerRef.current.invalidate();
        setCustomerInfo(null);
        setVerificationUnavailable(null);
        return;
      }
      const reqId = trackerRef.current.begin({ productId, target: clean, currency });
      setCustomerInfo(null);
      setVerificationUnavailable(null);
      setValidating(true);
      try {
        const info = await ApiService.verifyCustomer(productId, clean);
        if (trackerRef.current.accept(reqId, info)) {
          setCustomerInfo(trackerRef.current.current());
        }
      } catch (err: any) {
        if (trackerRef.current.current() === null) {
          setVerificationUnavailable(
            err?.message || 'Meter verification service is currently unavailable.'
          );
        }
      } finally {
        setValidating(false);
      }
    },
    [currency, productId]
  );

  useEffect(() => {
    if (meterNumber.trim().length >= 10) {
      void verifyMeter(meterNumber);
    } else {
      trackerRef.current.invalidate();
      setCustomerInfo(null);
      setVerificationUnavailable(null);
    }
  }, [meterNumber, verifyMeter]);

  const toggleCurrency = () => {
    debit.cancel();
    trackerRef.current.invalidate();
    setCustomerInfo(null);
    setVerificationUnavailable(null);
    walletToggleCurrency();
  };

  const setMeterNumber = (val: string) => {
    debit.cancel();
    trackerRef.current.invalidate();
    setCustomerInfo(null);
    setVerificationUnavailable(null);
    setMeterNumberState(val.replace(/[^0-9]/g, ''));
  };

  const setAmount = (val: string) => {
    debit.cancel();
    setAmountState(val);
  };

  const setPaymentMethod = (rail: PaymentRailType) => {
    debit.cancel();
    setPaymentMethodState(rail);
  };

  const handleStartPurchase = async () => {
    if (!capabilities.methods.includes(paymentMethod)) {
      Alert.alert('Payment unavailable', capabilities.message);
      return;
    }
    const cleanMeter = meterNumber.trim();
    const problems = rechargeProblems({ target: cleanMeter, amount, currency, productId });
    debit.setProblems(problems);
    if (problems.target || problems.amount) {
      Alert.alert('Check the recharge details', problems.target || problems.amount);
      return;
    }

    if (verificationUnavailable) {
      await ApiService.saveDraft('zesa', {
        meterNumber: cleanMeter,
        amount,
        currency,
        paymentMethod,
        savedAt: new Date().toISOString()
      });
      Alert.alert(
        'Verification Unavailable — Draft Saved',
        `${verificationUnavailable}\n\nYour meter and amount were saved as a draft. Payment is blocked until the meter holder can be verified.`
      );
      return;
    }

    if (!trackerRef.current.matches({ productId, target: cleanMeter, currency }) || !customerInfo?.isValid) {
      Alert.alert(
        'Meter Verification Required',
        customerInfo && !customerInfo.isValid
          ? customerInfo.customerName || 'This meter number was rejected by ZETDC verification.'
          : 'Wait for meter verification to complete and confirm the registered holder before paying.'
      );
      return;
    }

    const order = {
      target: cleanMeter,
      customerName: customerInfo.customerName,
      amount: Number(amount),
      currency,
      paymentMethod,
      isZesa: true,
      phone: user?.phone
    };
    const methodLabel =
      paymentMethod === 'Wallet'
        ? currency === 'USD'
          ? 'Wallet (StockAccount #4 USD Utility)'
          : 'Wallet (StockAccount #2 ZiG Utility)'
        : paymentMethod;

    debit.open(
      {
        ...order,
        service: 'ZETDC prepaid electricity',
        productId,
        recipient: customerInfo.customerName,
        paymentMethod: methodLabel
      },
      () => {
        void payment.start(order);
      }
    );
  };

  const copyToken = () => {
    if (tokenResult?.token) {
      const clean = tokenResult.token.replace(/-/g, '');
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(clean);
      } else if (Clipboard && Clipboard.setString) {
        Clipboard.setString(clean);
      }
      Alert.alert('Copied', '20-digit ZESA token copied to clipboard.');
    }
  };

  const shareToken = async () => {
    if (!tokenResult) return;
    const ref = tokenResult.agentReference || tokenResult.reference || '—';
    const tokenLine = tokenResult.token
      ? `Token: ${tokenResult.token}`
      : `Fulfillment Status: Pending token generation (Recover via Ref ${ref})`;
    const message =
      `ZETDC Electricity Receipt\n${tokenLine}\nUnits: ${formatUnitsLabel(tokenResult.kwh)}\n` +
      `Meter: ${tokenResult.target || meterNumber}\nCustomer: ${customerInfo?.customerName || 'Verified Account'}\n` +
      `Reference: ${ref}\nReceipt: ${tokenResult.receiptNumber || ref}`;
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({ title: 'ZETDC Electricity Receipt', text: message });
        } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(message);
          Alert.alert('Copied for Sharing', 'Receipt details copied to clipboard.');
        }
      } else {
        await Share.share({ message });
      }
    } catch {
      // User cancelled share
    }
  };

  const numericAmt = Number(amount);
  const estKwh =
    currency === 'USD' && Number.isFinite(numericAmt) && numericAmt > 0
      ? lifelineEstimator(numericAmt).kwh.toFixed(1)
      : '—';

  return {
    isSandbox,
    capabilities,
    currency,
    toggleCurrency,
    meterNumber,
    setMeterNumber,
    verifyMeter,
    customerInfo,
    verificationUnavailable,
    amount,
    setAmount,
    validating,
    paymentMethod,
    setPaymentMethod,
    tokenResult,
    modalVisible,
    setModalVisible,
    scannerVisible,
    setScannerVisible,
    payment,
    debit,
    estKwh,
    handleStartPurchase,
    copyToken,
    shareToken
  };
}

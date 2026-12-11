import { useState, useEffect, useCallback } from 'react';
import { Alert, Clipboard, Platform, Share } from 'react-native';
import { ApiService } from '../data/repositories/rechargeRepository';
import { useWallet } from '../context/WalletContext';
import { useAuth } from '../context/AuthContext';
import { usePaymentFlow } from './usePaymentFlow';
import { lifelineEstimator } from '../domain/services/lifelineEstimator';
import { PaymentRailType } from '../components/zesa/PaymentRailSelector';

/**
 * MVVM ViewModel for ZETDC / ZESA Prepaid Electricity (ProductID 41 USD & ProductID 24 ZiG)
 */
export function useZesaViewModel(initialMeter?: string) {
  const { currency, toggleCurrency, refreshStockAccounts } = useWallet();
  const [meterNumber, setMeterNumberState] = useState(initialMeter || '04192837461');
  const [customerInfo, setCustomerInfo] = useState<any>(null);
  const [amount, setAmount] = useState('20');
  const [validating, setValidating] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentRailType>('EcoCash');
  const [tokenResult, setTokenResult] = useState<any>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [scannerVisible, setScannerVisible] = useState(false);
  const { user } = useAuth();
  const payment = usePaymentFlow(result => {
    setTokenResult(result);
    setModalVisible(true);
    void refreshStockAccounts();
  });

  const verifyMeter = useCallback(async (meter: string) => {
    if (meter.length >= 10) {
      setValidating(true);
      try {
        const productId = currency === 'USD' ? 41 : 24;
        const info = await ApiService.verifyCustomer(productId, meter);
        setCustomerInfo(info);
      } catch (err) {
        console.warn('Meter verification error', err);
      } finally {
        setValidating(false);
      }
    } else {
      setCustomerInfo(null);
    }
  }, [currency]);

  useEffect(() => {
    if (meterNumber) {
      verifyMeter(meterNumber);
    }
  }, [meterNumber, verifyMeter]);

  const setMeterNumber = (val: string) => {
    setMeterNumberState(val.replace(/[^0-9]/g, ''));
  };

  const handleStartPurchase = () => {
    const numAmount = parseFloat(amount);
    if (!meterNumber || isNaN(numAmount) || numAmount <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid 11-digit meter number and amount.');
      return;
    }
    void payment.start({ target: meterNumber, customerName: customerInfo?.customerName, amount: numAmount,
      currency, paymentMethod, isZesa: true, phone: user?.phone || (customerInfo?.accountNumber?.startsWith('07') ? customerInfo.accountNumber : undefined) });
  };

  const copyToken = () => {
    if (tokenResult?.token) {
      const clean = tokenResult.token.replace(/-/g, '');
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(clean);
      } else if (Clipboard && Clipboard.setString) {
        Clipboard.setString(clean);
      }
      Alert.alert('Copied! 📋', '20-digit ZESA token copied to clipboard.');
    }
  };

  const shareToken = async () => {
    if (!tokenResult) return;
    const message = `⚡ ZESA Electricity Token\nToken: ${tokenResult.token}\nUnits: ${tokenResult.kwh ?? "Unavailable"} kWh\nMeter: ${tokenResult.target}\nCustomer: ${customerInfo?.customerName || 'Registered Account'}\nReceipt: ${tokenResult.receiptNumber || 'HOT-REC'}\nIssued by HOT Recharge V3`;
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({ title: 'ZESA Electricity Token', text: message });
        } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(message);
          Alert.alert('Copied for Sharing! 📲', 'Token details copied to clipboard.');
        }
      } else {
        await Share.share({ message });
      }
    } catch {
      // User cancelled share
    }
  };

  const estKwh = currency === 'USD' ? lifelineEstimator(Number(amount)).kwh.toFixed(1) : '—';

  return {
    currency,
    toggleCurrency,
    meterNumber,
    setMeterNumber,
    verifyMeter,
    customerInfo,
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
    handleStartPurchase,
    copyToken,
    shareToken,
    estKwh
  };
}

import { useDebitReview } from './useDebitReview';
import { rechargeProblems } from '../domain/validation/rechargeFormModel';
import { carrierDetector } from '../domain/services/carrierDetector';
import { classifyPurchaseOutcome } from '../domain/services/purchaseOutcome';
import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import { ApiService } from '../data/repositories/rechargeRepository';
import { useWallet } from '../context/WalletContext';
import { Tokens } from '../theme/tokens';
import type { CarrierInfo } from '../domain/entities/recharge';

export type AirtimeMode = 'universal_100' | 'airtime' | 'bundles' | 'pins';

export function useAirtimeViewModel(initialPhone?: string, initialTab?: string) {
  const debit = useDebitReview();
  const { currency, toggleCurrency: walletToggleCurrency, refreshStockAccounts } = useWallet();
  const [phoneNumber, setPhoneNumberState] = useState(initialPhone || '');
  const [mode, setModeState] = useState<AirtimeMode>(
    initialTab === 'bundles' ? 'bundles' : initialTab === 'pins' ? 'pins' : 'universal_100'
  );
  const [amount, setAmountState] = useState('');
  const [selectedBundle, setSelectedBundleState] = useState<string>('');
  const [selectedPinCode, setSelectedPinCodeState] = useState<string>('');
  const [bundles, setBundles] = useState<any[]>([]);
  const [pinStock, setPinStock] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<any>(null);

  const toggleCurrency = () => {
    debit.cancel();
    walletToggleCurrency();
  };

  const setPhoneNumber = (val: string) => {
    debit.cancel();
    setPhoneNumberState(val.replace(/[^0-9]/g, ''));
  };

  const setMode = (next: AirtimeMode) => {
    debit.cancel();
    setModeState(next);
  };

  const setAmount = (val: string) => {
    debit.cancel();
    setAmountState(val);
  };

  const setSelectedBundle = (code: string) => {
    debit.cancel();
    setSelectedBundleState(code);
  };

  const setSelectedPinCode = (code: string) => {
    debit.cancel();
    setSelectedPinCodeState(code);
  };

  const loadDynamicStock = useCallback(async () => {
    try {
      const [bundleItems, pinItems] = await Promise.all([
        ApiService.getProductStock(111),
        ApiService.getProductStock(35)
      ]);
      if (bundleItems.length > 0) {
        const mapped = bundleItems.map((b: any) => ({
          code: b.productCode,
          name: b.name,
          price: b.amount,
          validity: b.description
        }));
        setBundles(mapped);
        setSelectedBundleState((prev) => prev || String(mapped[0].code));
      } else {
        const legacy = await ApiService.getBundles();
        setBundles(legacy);
        if (legacy.length > 0) setSelectedBundleState((prev) => prev || String(legacy[0].code));
      }
      setPinStock(pinItems);
      if (pinItems.length > 0) {
        setSelectedPinCodeState((prev) => prev || String(pinItems[0].productCode));
      }
    } catch (err) {
      console.warn('Stock load error', err);
    }
  }, []);

  useEffect(() => {
    void loadDynamicStock();
  }, [loadDynamicStock]);

  const getCarrier = (num: string): CarrierInfo => {
    if (mode === 'universal_100') {
      return {
        name: `Universal Pinless (${currency === 'USD' ? 'Product 100' : 'Product 200'})`,
        color: Tokens.colors.hotGold,
        productId: currency === 'USD' ? 100 : 200,
        code: 'UNIVERSAL'
      };
    }
    const detected = carrierDetector(num);
    if (detected === 'Econet') {
      return { name: 'Econet Wireless', color: Tokens.colors.econetBlue, productId: currency === 'USD' ? 101 : 7, code: 'ECONET' };
    }
    if (detected === 'NetOne') {
      return { name: 'NetOne Cellular', color: Tokens.colors.netOneOrange, productId: currency === 'USD' ? 102 : 8, code: 'NETONE' };
    }
    if (detected === 'Telecel') {
      return { name: 'Telecel Zimbabwe', color: Tokens.colors.telecelRed, productId: currency === 'USD' ? 103 : 6, code: 'TELECEL' };
    }
    return { name: 'Universal Route (Product 100)', color: Tokens.colors.textMuted, productId: currency === 'USD' ? 100 : 200, code: 'UNIVERSAL' };
  };

  const carrier = getCarrier(phoneNumber);

  const executePurchase = async () => {
    const isBundle = mode === 'bundles';
    const isPin = mode === 'pins';
    const bundleObj = bundles.find((b) => b.code === selectedBundle);
    const pinObj = pinStock.find((p) => p.productCode === selectedPinCode);

    if (isBundle && (!bundleObj || typeof bundleObj.price !== 'number')) {
      Alert.alert('Select a Bundle', 'Please choose an available data bundle package.');
      return;
    }
    if (isPin && (!pinObj || typeof pinObj.amount !== 'number')) {
      Alert.alert('Select a PIN Denomination', 'Please choose an available PIN voucher denomination.');
      return;
    }

    const rawAmountStr = isBundle ? String(bundleObj.price) : isPin ? String(pinObj.amount) : amount;
    const rechargeAmount = Number(rawAmountStr);
    const productId = isBundle ? 111 : isPin ? 35 : carrier.productId;
    const productCode = isBundle ? selectedBundle : isPin ? selectedPinCode : undefined;
    const orderCurrency = isBundle || isPin ? 'USD' : currency;

    const problems = rechargeProblems({ target: phoneNumber, amount: rawAmountStr, currency: orderCurrency, productId });
    debit.setProblems(problems);
    if (problems.target || problems.amount) {
      Alert.alert('Check the recharge details', problems.target || problems.amount);
      return;
    }

    const recipient = await ApiService.verifyCustomer(productId, phoneNumber).catch(() => undefined);
    const paymentMethod = orderCurrency === 'USD' ? 'Wallet (StockAccount #3 USD)' : 'Wallet (StockAccount #1 ZiG)';

    debit.open(
      {
        recipient: recipient?.isValid ? recipient.customerName : undefined,
        service: isBundle ? bundleObj.name : isPin ? 'NetOne voucher PIN' : carrier.name,
        productId,
        target: phoneNumber,
        amount: rechargeAmount,
        currency: orderCurrency,
        paymentMethod
      },
      () => {
        void (async () => {
          setLoading(true);
          try {
            const res = await ApiService.recharge({
              productId,
              target: phoneNumber,
              amount: rechargeAmount,
              currency: orderCurrency,
              productCode,
              customerSMS: isBundle
                ? `Bundle ${bundleObj.name} credited to ${phoneNumber}`
                : `Airtime ${orderCurrency} ${rechargeAmount} credited to ${phoneNumber}`
            });

            const outcome = classifyPurchaseOutcome(res, productId);
            const warnSuffix = outcome.storageWarning ? `\n\nStorage Notice: ${outcome.storageWarning}` : '';

            if (outcome.kind !== 'DELIVERED') {
              Alert.alert(outcome.headline, `${outcome.detail}${warnSuffix}`);
              return;
            }

            void refreshStockAccounts();
            setLastReceipt(res);

            if (res.pin) {
              Alert.alert(
                'PIN Voucher Dispensed',
                `16-Digit PIN: ${res.pin}\nSerial: ${res.pinSerial || '—'}\nReceipt: ${res.receiptNumber}${warnSuffix}`
              );
            } else {
              Alert.alert(
                'Recharge Confirmed',
                `${isBundle ? bundleObj.name : `${orderCurrency} ${rechargeAmount.toFixed(2)} Pinless Airtime`} sent via Product #${productId} to ${phoneNumber}.\nRef: ${outcome.reference}${warnSuffix}`
              );
            }
          } catch (err: any) {
            Alert.alert('Recharge Declined', err?.message || 'Gateway rejected recharge.');
          } finally {
            setLoading(false);
          }
        })();
      }
    );
  };

  return {
    debit,
    currency,
    toggleCurrency,
    phoneNumber,
    setPhoneNumber,
    mode,
    setMode,
    amount,
    setAmount,
    selectedBundle,
    setSelectedBundle,
    selectedPinCode,
    setSelectedPinCode,
    bundles,
    pinStock,
    carrier,
    loading,
    lastReceipt,
    executePurchase
  };
}

import { useDebitReview } from './useDebitReview';
import { rechargeProblems } from '../domain/validation/rechargeFormModel';
import { carrierDetector } from '../domain/services/carrierDetector';
import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import { ApiService } from '../data/repositories/rechargeRepository';
import { useWallet } from '../context/WalletContext';
import { Tokens } from '../theme/tokens';
import { CarrierInfo } from '../components/airtime/CarrierInputCard';

export type AirtimeMode = 'universal_100' | 'airtime' | 'bundles' | 'pins';

export function useAirtimeViewModel(initialPhone?: string, initialTab?: string) {
  const debit = useDebitReview();
  const { currency, toggleCurrency, refreshStockAccounts } = useWallet();
  const [phoneNumber, setPhoneNumber] = useState(initialPhone || '0784529134');
  const [mode, setMode] = useState<AirtimeMode>(
    initialTab === 'bundles' ? 'bundles' : initialTab === 'pins' ? 'pins' : 'universal_100'
  );
  const [amount, setAmount] = useState('5');
  const [selectedBundle, setSelectedBundle] = useState<string>('W30');
  const [selectedPinCode, setSelectedPinCode] = useState<string>('NET-PIN-1');
  const [bundles, setBundles] = useState<any[]>([]);
  const [pinStock, setPinStock] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<any>(null);

  const loadDynamicStock = useCallback(async () => {
    try {
      const [bundleItems, pinItems] = await Promise.all([
        ApiService.getProductStock(111),
        ApiService.getProductStock(35)
      ]);
      if (bundleItems.length > 0) {
        setBundles(
          bundleItems.map((b: any) => ({
            code: b.productCode,
            name: b.name,
            price: b.amount,
            validity: b.description
          }))
        );
      } else {
        const legacy = await ApiService.getBundles();
        setBundles(legacy);
      }
      setPinStock(pinItems);
    } catch (err) {
      console.warn('Stock load error', err);
    }
  }, []);

  useEffect(() => {
    loadDynamicStock();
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
    if (!phoneNumber || phoneNumber.length < 10) {
      Alert.alert('Invalid Number', 'Please enter a valid 10-digit Zimbabwe mobile number');
      return;
    }

    const isBundle = mode === 'bundles';
    const isPin = mode === 'pins';
    const bundleObj = bundles.find((b) => b.code === selectedBundle);
    const pinObj = pinStock.find((p) => p.productCode === selectedPinCode);

    const rechargeAmount = isBundle
      ? bundleObj?.price || 3.5
      : isPin
      ? pinObj?.amount || 1.0
      : parseFloat(amount);

    const productId = isBundle ? 111 : isPin ? 35 : carrier.productId;
    const productCode = isBundle ? selectedBundle : isPin ? selectedPinCode : undefined;

    if (isNaN(rechargeAmount) || rechargeAmount <= 0) {
      Alert.alert('Invalid Amount', 'Please select or enter a valid recharge amount');
      return;
    }

    const problems = rechargeProblems({ target: phoneNumber, amount: String(rechargeAmount), currency: isBundle || isPin ? 'USD' : currency, productId });
    debit.setProblems(problems);
    if (problems.target || problems.amount) {
      Alert.alert('Check the recharge details', problems.target || problems.amount);
      return;
    }
    const recipient = await ApiService.verifyCustomer(productId, phoneNumber).catch(() => undefined);
    debit.open({ recipient: recipient?.isValid ? recipient.customerName : undefined, service: isBundle ? bundleObj?.name || 'Data bundle' : isPin ? 'NetOne voucher PIN' : carrier.name, productId, target: phoneNumber, amount: rechargeAmount, currency: isBundle || isPin ? 'USD' : currency }, () => {
      void (async () => {
        setLoading(true);
        try {
          const res = await ApiService.recharge({
            productId,
            target: phoneNumber,
            amount: rechargeAmount,
            currency: isBundle || isPin ? "USD" : currency,
            productCode,
            customerSMS: isBundle
              ? `Bundle ${bundleObj?.name} credited to ${phoneNumber}`
              : `Airtime ${currency} ${rechargeAmount} credited to ${phoneNumber}`
          });
          if (res.status !== 'SUCCESS') {
            Alert.alert('Confirmation pending', res.message || 'Check the Vault for the latest status.');
            return;
          }

          void refreshStockAccounts();
          setLastReceipt(res);

          if (res.pin) {
            Alert.alert(
              'PIN Voucher Dispensed! 🔑',
              `16-Digit PIN: ${res.pin}\nSerial: ${res.pinSerial}\nReceipt: ${res.receiptNumber}\nSaved to Offline Vault.`
            );
          } else {
            Alert.alert(
              'Recharge Confirmed! 🎉',
              `${isBundle ? bundleObj?.name : `${currency} ${rechargeAmount} Pinless Airtime`} sent via Product #${productId} to ${phoneNumber}.\nRef: ${res.reference}`
            );
          }
        } catch (err: any) {
          Alert.alert(
            'Transaction Failed ❌',
            `${err?.message || 'Gateway rejected recharge'}\nRecorded as FAILED in Transaction History for audit.`
          );
        } finally {
          setLoading(false);
        }
      })();
    });

  };

  return {
    debit,
    currency,
    toggleCurrency,
    phoneNumber,
    setPhoneNumber: (val: string) => setPhoneNumber(val.replace(/[^0-9]/g, '')),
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

import { useDebitReview } from './useDebitReview';
import { rechargeProblems } from '../domain/validation/rechargeFormModel';
import { createVerificationTracker, type VerifiedRecipientRecord } from '../domain/services/verificationTracker';
import { classifyPurchaseOutcome } from '../domain/services/purchaseOutcome';
import { useState, useEffect, useMemo, useRef } from 'react';
import { Alert } from 'react-native';
import { ApiService } from '../data/repositories/rechargeRepository';
import { useWallet } from '../context/WalletContext';

export interface DynamicV3Product {
  productId: number;
  name: string;
  accountTypeId: number;
  category?: string;
  currency: 'USD' | 'ZiG';
  network?: string;
  minimumRecharge?: number;
  maxRecharge?: number;
  targetType?: string;
  targetInfo?: string;
  hasDynamicStock?: boolean;
  supportsCustomerQuery?: boolean;
  requiredOptions?: Array<{
    name: string;
    parameterType?: string;
    description?: string;
  }>;
  metaData?: Record<string, any>;
}

const VERIFICATION_MANDATORY_PRODUCTS = new Set([15, 24, 30, 31, 32, 33, 40, 41, 42]);

export function useDynamicCatalogViewModel() {
  const debit = useDebitReview();
  const trackerRef = useRef(createVerificationTracker());
  const { refreshStockAccounts } = useWallet();
  const [products, setProducts] = useState<DynamicV3Product[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [search, setSearch] = useState('');
  const [walletFilter, setWalletFilter] = useState<number>(0);

  const [selectedProduct, setSelectedProduct] = useState<DynamicV3Product | null>(null);
  const [stockPackages, setStockPackages] = useState<any[]>([]);
  const [loadingStock, setLoadingStock] = useState(false);

  const [target, setTargetState] = useState('');
  const [amount, setAmountState] = useState('');
  const [optionValues, setOptionValues] = useState<Record<string, string>>({});
  const [customerInfo, setCustomerInfo] = useState<VerifiedRecipientRecord | null>(null);
  const [verificationUnavailable, setVerificationUnavailable] = useState<string | null>(null);
  const [verifyingCustomer, setVerifyingCustomer] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<any>(null);

  const setTarget = (val: string) => {
    debit.cancel();
    trackerRef.current.invalidate();
    setCustomerInfo(null);
    setVerificationUnavailable(null);
    setTargetState(val);
  };

  const setAmount = (val: string) => {
    debit.cancel();
    setAmountState(val);
  };

  const loadCatalog = async () => {
    setLoadingCatalog(true);
    try {
      const list = await ApiService.getProducts();
      setProducts(list);
      if (list.length > 0 && !selectedProduct) {
        void selectProduct(list[0]);
      }
    } finally {
      setLoadingCatalog(false);
    }
  };

  useEffect(() => {
    void loadCatalog().catch(() => undefined);
  }, []);

  const selectProduct = async (prod: DynamicV3Product) => {
    debit.cancel();
    trackerRef.current.invalidate();
    setSelectedProduct(prod);
    setCustomerInfo(null);
    setVerificationUnavailable(null);
    setLastResult(null);
    setTargetState('');
    setAmountState('');

    const defaults: Record<string, string> = {};
    (prod.requiredOptions || []).forEach((opt) => {
      defaults[opt.name] = '';
    });
    setOptionValues(defaults);

    const needsStock =
      prod.hasDynamicStock ||
      (prod.requiredOptions || []).some((o) => o.name.toLowerCase() === 'productcode') ||
      String(prod.metaData?.StockQuery || '').toLowerCase() === 'true';

    if (needsStock) {
      setLoadingStock(true);
      try {
        const pkgs = await ApiService.getProductStock(prod.productId);
        setStockPackages(pkgs);
        if (pkgs.length > 0) {
          setOptionValues((prev) => ({
            ...prev,
            ProductCode: String(pkgs[0].productCode)
          }));
          if (pkgs[0].amount) {
            setAmountState(String(pkgs[0].amount));
          }
        }
      } catch {
        setStockPackages([]);
      } finally {
        setLoadingStock(false);
      }
    } else {
      setStockPackages([]);
    }
  };

  const setOptionValue = (key: string, val: string) => {
    debit.cancel();
    setOptionValues((prev) => ({ ...prev, [key]: val }));
  };

  const verifyCustomer = async () => {
    if (!selectedProduct || !target.trim()) return;
    const cleanTarget = target.trim();
    const reqId = trackerRef.current.begin({
      productId: selectedProduct.productId,
      target: cleanTarget,
      currency: selectedProduct.currency
    });
    setCustomerInfo(null);
    setVerificationUnavailable(null);
    setVerifyingCustomer(true);
    try {
      const info = await ApiService.verifyCustomer(selectedProduct.productId, cleanTarget);
      if (trackerRef.current.accept(reqId, info)) {
        setCustomerInfo(trackerRef.current.current());
      }
    } catch (err: any) {
      const msg = err?.message || 'Could not verify customer account.';
      setVerificationUnavailable(msg);
      Alert.alert('Customer Verification Unavailable', msg);
    } finally {
      setVerifyingCustomer(false);
    }
  };

  const executeDynamicRecharge = async () => {
    if (!selectedProduct) return;
    const cleanTarget = target.trim();
    const numericAmount = Number(amount);

    for (const opt of selectedProduct.requiredOptions || []) {
      if (!optionValues[opt.name]?.trim()) {
        Alert.alert('Required V3 Option Missing', `Please provide ${opt.name} (${opt.description || 'required by HOT V3'}).`);
        return;
      }
    }

    const problems = rechargeProblems({
      target: cleanTarget,
      amount,
      currency: selectedProduct.currency,
      productId: selectedProduct.productId
    });
    debit.setProblems(problems);
    if (problems.target || problems.amount) {
      Alert.alert('Check the recharge details', problems.target || problems.amount);
      return;
    }

    const needsVerification =
      Boolean(selectedProduct.supportsCustomerQuery) || VERIFICATION_MANDATORY_PRODUCTS.has(selectedProduct.productId);

    if (needsVerification) {
      if (verificationUnavailable) {
        await ApiService.saveDraft('dynamic_catalog', {
          productId: selectedProduct.productId,
          target: cleanTarget,
          amount,
          optionValues,
          savedAt: new Date().toISOString()
        });
        Alert.alert(
          'Verification Unavailable — Draft Saved',
          `${verificationUnavailable}\n\nYour entry was saved as a draft. Payment is blocked until the recipient can be verified.`
        );
        return;
      }
      if (
        !trackerRef.current.matches({
          productId: selectedProduct.productId,
          target: cleanTarget,
          currency: selectedProduct.currency
        }) ||
        !customerInfo?.isValid
      ) {
        Alert.alert(
          'Recipient Verification Required',
          customerInfo && !customerInfo.isValid
            ? customerInfo.customerName || 'Account was rejected by provider verification.'
            : 'Verify the recipient account first before approving this payment.'
        );
        return;
      }
    }

    const walletNames = ['', 'ZiG (#1)', 'ZiG Utility (#2)', 'USD (#3)', 'USD Utility (#4)'];
    const paymentMethod = `Wallet (StockAccount ${walletNames[selectedProduct.accountTypeId] || '#' + selectedProduct.accountTypeId})`;

    debit.open(
      {
        service: selectedProduct.name,
        productId: selectedProduct.productId,
        accountTypeId: selectedProduct.accountTypeId,
        target: cleanTarget,
        amount: numericAmount,
        currency: selectedProduct.currency,
        paymentMethod,
        recipient: customerInfo?.isValid ? customerInfo.customerName : undefined
      },
      () => {
        void (async () => {
          setSubmitting(true);
          try {
            const res = await ApiService.recharge({
              productId: selectedProduct.productId,
              target: cleanTarget,
              amount: numericAmount,
              currency: selectedProduct.currency,
              productCode: optionValues.ProductCode || undefined,
              notifyNumber: optionValues.NotifyNumber || undefined,
              rechargeOptions: optionValues
            });
            const outcome = classifyPurchaseOutcome(res, selectedProduct.productId);
            const warnSuffix = outcome.storageWarning ? `\n\nStorage Notice: ${outcome.storageWarning}` : '';

            if (outcome.kind !== 'DELIVERED') {
              Alert.alert(outcome.headline, `${outcome.detail}${warnSuffix}`);
              return;
            }
            setLastResult(res);
            await refreshStockAccounts();

            Alert.alert(
              'Dynamic V3 Recharge Confirmed',
              `${selectedProduct.name} (#${selectedProduct.productId})\nTarget: ${cleanTarget}\nAmount: ${selectedProduct.currency} ${numericAmount.toFixed(2)}\nRef: ${outcome.reference}` +
                (res.token ? `\nToken: ${res.token}` : '') +
                (res.pin ? `\nPIN: ${res.pin}` : '') +
                warnSuffix
            );
          } catch (err: any) {
            Alert.alert('Recharge Declined', err?.message || 'Gateway rejected request.');
          } finally {
            setSubmitting(false);
          }
        })();
      }
    );
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (walletFilter !== 0 && p.accountTypeId !== walletFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        String(p.productId).includes(q) ||
        (p.network || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, walletFilter]);

  return {
    debit,
    products,
    filteredProducts,
    loadingCatalog,
    loadCatalog,
    search,
    setSearch,
    walletFilter,
    setWalletFilter,
    selectedProduct,
    selectProduct,
    stockPackages,
    loadingStock,
    target,
    setTarget,
    amount,
    setAmount,
    optionValues,
    setOptionValue,
    customerInfo,
    verificationUnavailable,
    verifyingCustomer,
    verifyCustomer,
    submitting,
    lastResult,
    executeDynamicRecharge
  };
}

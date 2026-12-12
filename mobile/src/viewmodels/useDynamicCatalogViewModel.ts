import { useDebitReview } from './useDebitReview';
import { rechargeProblems } from '../domain/validation/rechargeFormModel';
import { useState, useEffect, useMemo } from 'react';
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

/**
 * MVVM ViewModel for Generic Dynamic HOT V3 Product Explorer (/products/0 + requiredOptions + /query/stock/{ProductId})
 */
export function useDynamicCatalogViewModel() {
  const debit = useDebitReview();
  const { refreshStockAccounts } = useWallet();
  const [products, setProducts] = useState<DynamicV3Product[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [search, setSearch] = useState('');
  const [walletFilter, setWalletFilter] = useState<number>(0); // 0 = All, 1..4 = StockAccounts

  const [selectedProduct, setSelectedProduct] = useState<DynamicV3Product | null>(null);
  const [stockPackages, setStockPackages] = useState<any[]>([]);
  const [loadingStock, setLoadingStock] = useState(false);

  const [target, setTarget] = useState('0784529134');
  const [amount, setAmount] = useState('5');
  const [optionValues, setOptionValues] = useState<Record<string, string>>({});
  const [customerInfo, setCustomerInfo] = useState<any>(null);
  const [verifyingCustomer, setVerifyingCustomer] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<any>(null);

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
    setSelectedProduct(prod);
    setCustomerInfo(null);
    setLastResult(null);

    // Smart default target & amount based on dynamic product metadata
    const isElectricity = prod.productId === 41 || prod.productId === 24 || prod.category === 'Electricity';
    const isNyaradzo = prod.productId === 15 || prod.productId === 42 || prod.network === 'Nyaradzo';
    const isTelOne = [30, 31, 32, 33, 40].includes(prod.productId) || prod.network === 'TelOne';

    setTarget(
      isElectricity
        ? '04192837461'
        : isNyaradzo
        ? 'NYR-884920'
        : isTelOne
        ? '0242700123'
        : '0784529134'
    );

    const minAmt = Number(prod.minimumRecharge || (prod.currency === 'ZiG' ? 50 : 1));
    setAmount(String(Math.max(minAmt, prod.currency === 'ZiG' ? 100 : 5)));

    // Pre-initialize dynamic requiredOptions
    const defaults: Record<string, string> = {};
    (prod.requiredOptions || []).forEach((opt) => {
      if (opt.name.toLowerCase().includes('notify')) {
        defaults[opt.name] = '0784529134';
      } else {
        defaults[opt.name] = '';
      }
    });
    setOptionValues(defaults);

    // Dynamically query /query/stock/{ProductId} if applicable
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
            setAmount(String(pkgs[0].amount));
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
    setOptionValues((prev) => ({ ...prev, [key]: val }));
  };

  const verifyCustomer = async () => {
    if (!selectedProduct || !target.trim()) return;
    setVerifyingCustomer(true);
    try {
      const info = await ApiService.verifyCustomer(selectedProduct.productId, target.trim());
      setCustomerInfo(info);
    } catch (err: any) {
      Alert.alert('Customer Query', err?.message || 'Could not verify customer account.');
    } finally {
      setVerifyingCustomer(false);
    }
  };

  const executeDynamicRecharge = async () => {
    if (!selectedProduct) return;
    const numericAmount = parseFloat(amount);
    if (!target.trim()) {
      Alert.alert('Missing Target', `Please enter ${selectedProduct.targetType || 'target account'}.`);
      return;
    }
    if (isNaN(numericAmount) || numericAmount <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid recharge amount.');
      return;
    }

    // Validate requiredOptions dynamically
    for (const opt of selectedProduct.requiredOptions || []) {
      if (!optionValues[opt.name]?.trim()) {
        Alert.alert('Required V3 Option Missing', `Please provide ${opt.name} (${opt.description || 'required by HOT V3'}).`);
        return;
      }
    }

    const problems = rechargeProblems({ target, amount, currency: selectedProduct.currency, productId: selectedProduct.productId });
    debit.setProblems(problems);
    if (problems.target || problems.amount) {
      Alert.alert('Check the recharge details', problems.target || problems.amount);
      return;
    }
    debit.open({ service: selectedProduct.name, productId: selectedProduct.productId, accountTypeId: selectedProduct.accountTypeId, target: target.trim(), amount: numericAmount, currency: selectedProduct.currency, recipient: customerInfo?.isValid && customerInfo.accountNumber === target.trim() ? customerInfo.customerName : undefined }, () => {
      void (async () => {
        setSubmitting(true);
        try {
          const res = await ApiService.recharge({
            productId: selectedProduct.productId,
            target: target.trim(),
            amount: numericAmount,
            currency: selectedProduct.currency,
            productCode: optionValues.ProductCode || undefined,
            notifyNumber: optionValues.NotifyNumber || undefined,
            rechargeOptions: optionValues
          });
          if (res.status !== 'SUCCESS') {
            Alert.alert('Confirmation pending', res.message || 'Check the Vault for the latest status.');
            return;
          }
          setLastResult(res);
          const isUtility = selectedProduct.accountTypeId === 2 || selectedProduct.accountTypeId === 4;

          await refreshStockAccounts();

          Alert.alert(
            'Dynamic V3 Recharge Succeeded! ✅',
            `${selectedProduct.name} (#${selectedProduct.productId})\nTarget: ${target}\nAmount: ${selectedProduct.currency} ${numericAmount.toFixed(2)}` +
              (res.token ? `\nToken: ${res.token}` : '') +
              (res.pin ? `\nPIN: ${res.pin}` : '')
          );
        } catch (err: any) {
          Alert.alert('Recharge Failed (Logged to Vault)', err?.message || 'Gateway rejected request.');
        } finally {
          setSubmitting(false);
        }
      })();
    });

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
    verifyingCustomer,
    verifyCustomer,
    submitting,
    lastResult,
    executeDynamicRecharge
  };
}

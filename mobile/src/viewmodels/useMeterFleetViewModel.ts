import { useState, useEffect, useMemo } from 'react';
import { Alert } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { ApiService } from '../data/repositories/rechargeRepository';
import { useWallet } from '../context/WalletContext';
import { useDebitReview } from './useDebitReview';
import {
  buildValidatedBatchPlan,
  executeResumableBatch,
  type PersistedBatchState
} from '../domain/services/batchPlan';
import type { SavedMeter } from '../domain/entities/recharge';

/**
 * MVVM ViewModel for Multi-Property ZETDC Meter Fleet Batch Checkout
 */
export function useMeterFleetViewModel() {
  const debit = useDebitReview();
  const { currency, toggleCurrency: walletToggleCurrency, refreshStockAccounts } = useWallet();
  const [meters, setMeters] = useState<SavedMeter[]>([]);
  const [selectedMeters, setSelectedMeters] = useState<Record<string, boolean>>({});
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [newNickname, setNewNickname] = useState('');
  const [newMeterNumber, setNewMeterNumber] = useState('');
  const [addingMeter, setAddingMeter] = useState(false);
  const [loading, setLoading] = useState(false);
  const [batchState, setBatchState] = useState<PersistedBatchState | null>(null);
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    Promise.all([ApiService.getSavedMeters(), ApiService.getBatchState()])
      .then(([loadedMeters, savedState]) => {
        setMeters(loadedMeters);
        setBatchState(savedState);
      })
      .catch(() => undefined);
  }, []);

  const toggleCurrency = () => {
    debit.cancel();
    walletToggleCurrency();
  };

  const toggleSelect = (id: string) => {
    debit.cancel();
    setSelectedMeters((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleAll = () => {
    debit.cancel();
    const allSelected = meters.length > 0 && meters.every((m) => selectedMeters[m.id]);
    const next: Record<string, boolean> = {};
    meters.forEach((m) => {
      next[m.id] = !allSelected;
    });
    setSelectedMeters(next);
  };

  const setMeterAmount = (id: string, value: string) => {
    debit.cancel();
    setAmounts((prev) => ({ ...prev, [id]: value }));
  };

  const addVerifiedMeter = async () => {
    const cleanMeter = newMeterNumber.trim().replace(/\s+/g, '');
    const cleanNick = newNickname.trim() || `Meter ${cleanMeter.slice(-4)}`;
    if (!/^\d{11,13}$/.test(cleanMeter)) {
      Alert.alert('Invalid Meter', 'Enter an 11-digit ZETDC meter number.');
      return;
    }
    if (meters.some((m) => m.meterNumber === cleanMeter)) {
      Alert.alert('Duplicate Meter', 'This meter number is already in your fleet.');
      return;
    }
    setAddingMeter(true);
    try {
      const productId = currency === 'USD' ? 41 : 24;
      const verified = await ApiService.verifyCustomer(productId, cleanMeter);
      if (!verified?.isValid) {
        Alert.alert('Meter Rejected', verified?.customerName || 'Could not verify this meter number on ZETDC.');
        return;
      }
      const entry: SavedMeter = {
        id: 'MTR-' + randomUUID(),
        nickname: cleanNick,
        meterNumber: cleanMeter,
        customerName: verified.customerName,
        address: verified.address || 'Verified ZETDC Account',
        estRemainingKwh: 0,
        lifelineEligible: true
      };
      const updated = [...meters, entry];
      await ApiService.saveSavedMeters(updated);
      setMeters(updated);
      setSelectedMeters((prev) => ({ ...prev, [entry.id]: true }));
      setNewMeterNumber('');
      setNewNickname('');
    } catch (err: any) {
      Alert.alert('Meter Verification Unavailable', err?.message || 'Unable to verify meter right now.');
    } finally {
      setAddingMeter(false);
    }
  };

  const removeMeter = async (id: string) => {
    debit.cancel();
    const updated = meters.filter((m) => m.id !== id);
    await ApiService.saveSavedMeters(updated);
    setMeters(updated);
    setSelectedMeters((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  };

  const plan = useMemo(
    () => buildValidatedBatchPlan(meters, selectedMeters, amounts, currency),
    [meters, selectedMeters, amounts, currency]
  );

  const selectedCount = useMemo(
    () => meters.filter((m) => selectedMeters[m.id]).length,
    [meters, selectedMeters]
  );

  const calculateTotal = () => plan.totalCents / 100;

  const handleBatchRecharge = () => {
    setShowErrors(true);
    if (selectedCount === 0) {
      Alert.alert('No Meters Selected', 'Select at least one verified property meter to recharge.');
      return;
    }
    if (!plan.ok) {
      const firstError = Object.values(plan.errors)[0] || 'Enter a valid amount for every selected meter.';
      Alert.alert('Invalid Batch Amounts', firstError);
      return;
    }

    const totalAmount = plan.totalCents / 100;
    const productId = currency === 'USD' ? 41 : 24;
    const paymentMethod =
      currency === 'USD' ? 'Wallet (StockAccount #4 USD Utility)' : 'Wallet (StockAccount #2 ZiG Utility)';

    debit.open(
      {
        service: `ZETDC Fleet Batch (${plan.items.length} meters)`,
        productId,
        target: plan.items.map((i) => i.meterNumber).join(', '),
        amount: totalAmount,
        currency,
        paymentMethod,
        recipient: `${plan.items.length} verified meters`
      },
      () => {
        void (async () => {
          setLoading(true);
          try {
            const prev = await ApiService.getBatchState();
            const finalState = await executeResumableBatch({
              plan,
              previousBatch: prev,
              persist: (s) => ApiService.saveBatchState(s),
              checkStatus: (ref) => ApiService.auditTransactionStatus(ref),
              submitItem: (item) =>
                ApiService.recharge({
                  productId: item.productId,
                  target: item.meterNumber,
                  amount: item.amountCents / 100,
                  currency: item.currency,
                  agentReference: item.agentReference
                }),
              makeId: () => randomUUID()
            });
            setBatchState(finalState);
            await refreshStockAccounts();

            const delivered = finalState.items.filter((i) => i.status === 'SUCCESS' && Boolean(i.token)).length;
            const pending = finalState.items.filter((i) => i.status === 'PENDING' || (i.status === 'SUCCESS' && !i.token)).length;
            const failed = finalState.items.filter((i) => i.status === 'FAILED').length;

            Alert.alert(
              'Batch Execution Summary',
              `Batch ID: ${finalState.batchId}\nDelivered: ${delivered} of ${finalState.items.length}\nPending / Recovery: ${pending}\nFailed: ${failed}\n\nSettled items are locked and will never be double-charged on retry.`
            );
          } catch (err: any) {
            Alert.alert('Batch Error', err?.message || 'Unable to execute batch recharge.');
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
    meters,
    selectedMeters,
    selectedCount,
    amounts,
    plan,
    showErrors,
    newNickname,
    setNewNickname,
    newMeterNumber,
    setNewMeterNumber: (val: string) => setNewMeterNumber(val.replace(/[^0-9]/g, '')),
    addingMeter,
    addVerifiedMeter,
    removeMeter,
    loading,
    batchState,
    batchResults: batchState?.items ?? [],
    toggleSelect,
    toggleAll,
    setMeterAmount,
    calculateTotal,
    handleBatchRecharge
  };
}

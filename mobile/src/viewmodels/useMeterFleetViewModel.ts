import { useState, useEffect } from 'react';
import { Alert } from 'react-native';
import { ApiService, SavedMeter } from '../services/api';

/**
 * MVVM ViewModel for Multi-Property ZETDC Meter Fleet Batch Checkout
 */
export function useMeterFleetViewModel() {
  const [meters, setMeters] = useState<SavedMeter[]>([]);
  const [selectedMeters, setSelectedMeters] = useState<Record<string, boolean>>({ m1: true, m2: true });
  const [amounts, setAmounts] = useState<Record<string, string>>({ m1: '20', m2: '10', m3: '50', m4: '15' });
  const [loading, setLoading] = useState(false);
  const [batchResults, setBatchResults] = useState<any[]>([]);

  useEffect(() => {
    ApiService.getSavedMeters().then(setMeters);
  }, []);

  const toggleSelect = (id: string) => {
    setSelectedMeters((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleAll = () => {
    const allSelected = meters.every((m) => selectedMeters[m.id]);
    const next: Record<string, boolean> = {};
    meters.forEach((m) => {
      next[m.id] = !allSelected;
    });
    setSelectedMeters(next);
  };

  const setMeterAmount = (id: string, value: string) => {
    setAmounts((prev) => ({ ...prev, [id]: value }));
  };

  const calculateTotal = () =>
    meters.reduce((sum, m) => {
      if (selectedMeters[m.id]) {
        const val = parseFloat(amounts[m.id] || '0');
        return sum + (isNaN(val) ? 0 : val);
      }
      return sum;
    }, 0);

  const handleBatchRecharge = async () => {
    const toRecharge = meters
      .filter((m) => selectedMeters[m.id])
      .map((m) => ({
        meterNumber: m.meterNumber,
        customerName: `${m.nickname} (${m.customerName})`,
        amount: parseFloat(amounts[m.id] || '10'),
        currency: 'USD' as const
      }));

    if (toRecharge.length === 0) {
      Alert.alert('No Meters Selected', 'Please select at least one property meter to recharge.');
      return;
    }

    setLoading(true);
    try {
      const results = await ApiService.batchRecharge(toRecharge);
      setBatchResults(results);

      for (const res of results) {
        await ApiService.saveToOfflineVault({
          id: `BATCH-${Date.now()}-${res.target}`,
          type: 'ZESA',
          target: res.target,
          customerName: res.customerName || 'Property Fleet Meter',
          amount: res.amount || 20,
          currency: 'USD',
          token: res.token,
          kwh: res.kwh,
          receiptNumber: res.receiptNumber,
          status: 'SUCCESS',
          timestamp: new Date().toISOString()
        });
      }

      Alert.alert(
        'Batch Purchase Succeeded! 🎉',
        `Successfully generated tokens for ${results.length} property meters!\nTotal USD $${calculateTotal().toFixed(2)} charged.\nTokens committed to your Offline Vault.`
      );
    } catch (err: any) {
      Alert.alert('Batch Failed', err?.message || 'Failed to complete batch recharge');
    } finally {
      setLoading(false);
    }
  };

  return {
    meters,
    selectedMeters,
    amounts,
    loading,
    batchResults,
    toggleSelect,
    toggleAll,
    setMeterAmount,
    calculateTotal,
    handleBatchRecharge
  };
}

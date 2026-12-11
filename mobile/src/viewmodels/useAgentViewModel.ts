import { useState, useEffect } from 'react';
import { Alert } from 'react-native';
import { ApiService } from '../data/repositories/rechargeRepository';
import type { AgentMetrics } from '../domain/entities/recharge';

/**
 * MVVM ViewModel for Merchant & Reseller Agent Point-of-Sale Console
 */
export function useAgentViewModel() {
  const [metrics, setMetrics] = useState<AgentMetrics | null>(null);
  const [sellTarget, setSellTarget] = useState('0771234567');
  const [sellAmount, setSellAmount] = useState('5');
  const [dispensing, setDispensing] = useState(false);

  useEffect(() => {
    ApiService.getAgentMetrics().then(setMetrics);
  }, []);

  const handleAgentSell = async () => {
    const num = parseFloat(sellAmount);
    if (!sellTarget || isNaN(num) || num <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid target number and amount.');
      return;
    }

    setDispensing(true);
    try {
      await ApiService.recharge({
        productId: 100,
        target: sellTarget.trim(),
        amount: num,
        currency: 'USD',
        customerSMS: 'Agent POS Airtime Recharge'
      });
      const commission = (num * 0.025).toFixed(2);
      Alert.alert(
        'Voucher Dispensed to Walk-in Customer! ⚡',
        `Sold: $${num.toFixed(2)} Airtime (Product #100) to ${sellTarget}\nEarned Commission: +$${commission} USD\nSaved to Vault & float ledger.`
      );
    } catch (err: any) {
      Alert.alert('POS Dispensation Failed', err?.message || 'Unable to complete walk-in sale.');
    } finally {
      setDispensing(false);
    }
  };

  const estimatedCommission = (parseFloat(sellAmount || '0') * 0.025).toFixed(2);

  return {
    metrics,
    sellTarget,
    setSellTarget,
    sellAmount,
    setSellAmount,
    dispensing,
    estimatedCommission,
    handleAgentSell
  };
}

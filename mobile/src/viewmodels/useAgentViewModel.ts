import { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import { ApiService } from '../data/repositories/rechargeRepository';
import { classifyPurchaseOutcome, type ClassifiedPurchaseOutcome } from '../domain/services/purchaseOutcome';
import { rechargeProblems } from '../domain/validation/rechargeFormModel';
import type { AgentMetrics } from '../domain/entities/recharge';
import { useDebitReview } from './useDebitReview';

/**
 * MVVM ViewModel for Merchant & Reseller Agent Point-of-Sale Console
 */
export function useAgentViewModel() {
  const debit = useDebitReview();
  const [metrics, setMetrics] = useState<AgentMetrics | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(true);
  const [sellTarget, setSellTargetState] = useState('');
  const [sellAmount, setSellAmountState] = useState('');
  const [dispensing, setDispensing] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<ClassifiedPurchaseOutcome | null>(null);

  const loadMetrics = useCallback(async () => {
    setLoadingMetrics(true);
    try {
      const m = await ApiService.getAgentMetrics();
      setMetrics(m);
    } catch {
      setMetrics(null);
    } finally {
      setLoadingMetrics(false);
    }
  }, []);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const setSellTarget = (val: string) => {
    debit.cancel();
    setSellTargetState(val.replace(/[^0-9+]/g, ''));
  };

  const setSellAmount = (val: string) => {
    debit.cancel();
    setSellAmountState(val);
  };

  const handleAgentSell = async () => {
    const cleanTarget = sellTarget.trim();
    const problems = rechargeProblems({
      target: cleanTarget,
      amount: sellAmount,
      currency: 'USD',
      productId: 100
    });
    debit.setProblems(problems);
    if (problems.target || problems.amount) {
      Alert.alert('Validation Error', problems.target || problems.amount || 'Check recipient and amount.');
      return;
    }

    const num = Number(sellAmount);
    const verified = await ApiService.verifyCustomer(100, cleanTarget).catch(() => undefined);

    debit.open(
      {
        service: 'Agent POS Universal Pinless Airtime',
        productId: 100,
        target: cleanTarget,
        amount: num,
        currency: 'USD',
        paymentMethod: 'Agent Float (StockAccount #3 USD)',
        recipient: verified?.isValid ? verified.customerName : undefined
      },
      () => {
        void (async () => {
          setDispensing(true);
          try {
            const res = await ApiService.recharge({
              productId: 100,
              target: cleanTarget,
              amount: num,
              currency: 'USD',
              customerSMS: 'Agent POS Airtime Recharge'
            });
            const outcome = classifyPurchaseOutcome(res, 100);
            setLastOutcome(outcome);
            await loadMetrics();

            const warnSuffix = outcome.storageWarning ? `\n\nStorage Notice: ${outcome.storageWarning}` : '';

            if (outcome.kind === 'DELIVERED') {
              Alert.alert(
                'Sale Settled & Delivered',
                `Sold: USD ${num.toFixed(2)} Airtime (Product #100) to ${cleanTarget}\n` +
                  `Reference: ${outcome.reference}\n` +
                  `Settled Commission: +$${outcome.earnedCommissionUsd.toFixed(2)} USD` +
                  warnSuffix
              );
            } else {
              Alert.alert(
                outcome.headline,
                `${outcome.detail}${warnSuffix}`
              );
            }
          } catch (err: any) {
            setLastOutcome({
              kind: 'DECLINED',
              isDelivered: false,
              requiresFulfillmentRecovery: false,
              earnedCommissionUsd: 0,
              reference: '—',
              headline: 'POS Sale Declined',
              detail: err?.message || 'Unable to complete walk-in sale.'
            });
            Alert.alert('POS Sale Declined', err?.message || 'Unable to complete walk-in sale.');
          } finally {
            setDispensing(false);
          }
        })();
      }
    );
  };

  const parsed = Number(sellAmount);
  const projectedSettledCommission =
    Number.isFinite(parsed) && parsed > 0 ? ((Math.round(parsed * 100) * 250) / 1_000_000).toFixed(2) : '0.00';

  return {
    debit,
    metrics,
    loadingMetrics,
    loadMetrics,
    sellTarget,
    setSellTarget,
    sellAmount,
    setSellAmount,
    dispensing,
    projectedSettledCommission,
    lastOutcome,
    handleAgentSell
  };
}

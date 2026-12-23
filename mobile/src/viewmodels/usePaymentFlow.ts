import { useRef, useState } from 'react';
import { ApiService, rechargeRepository } from '../data/repositories/rechargeRepository';
import { classifyPurchaseError, classifyPurchaseOutcome, type PurchaseOutcomeKind } from '../domain/services/purchaseOutcome';
import { nextStepFor, toneFor, type StatusTone } from '../copy/plainWords';
import type { RechargeResult, Currency } from '../domain/entities/recharge';

export interface PaymentOrder {
  target: string;
  customerName?: string;
  phone?: string;
  amount: number;
  currency: Currency;
  paymentMethod: string;
  isZesa: boolean;
}

export function usePaymentFlow(onSuccess: (result: RechargeResult) => void) {
  const busy = useRef(false);
  const [state, setState] = useState<{ message: string; running: boolean; visible: boolean; nextStep?: string; tone?: StatusTone }>({ message: '', running: false, visible: false });
  const dismiss = () => setState((current) => (current.running ? current : { ...current, visible: false }));

  const start = async (order: PaymentOrder) => {
    if (busy.current) return;
    busy.current = true;
    setState({ visible: true, running: true, message: 'Submitting your order…' });
    const productId = order.isZesa ? (order.currency === 'USD' ? 41 : 24) : (order.currency === 'USD' ? 100 : 200);
    const input = {
      productId,
      target: order.target,
      amount: order.amount,
      currency: order.currency,
      notifyNumber: order.phone
    };
    const show = (message: string, running = false, kind?: PurchaseOutcomeKind) =>
      setState({ visible: true, running, message, nextStep: kind ? nextStepFor(kind) : undefined, tone: kind ? toneFor(kind) : undefined });
    let pendingReference: string | undefined;
    try {
      const latest = await ApiService.paymentMethods();
      if (!latest.methods.some(method => method === order.paymentMethod)) {
        show(latest.message);
        return;
      }
      let result: RechargeResult;
      if (order.paymentMethod === 'Wallet') {
        result = await rechargeRepository.recharge(input);
      } else {
        if (!order.phone) throw new Error('A mobile number is required for mobile money collection.');
        const reservation = await rechargeRepository.reserveRecharge(input);
        pendingReference = reservation.agentReference;
        if (reservation.status !== 'RESERVED') {
          show('Reservation pending confirmation. Check Vault with Reference ' + reservation.agentReference, false, 'AWAITING_PROVIDER');
          return;
        }
        show('Requesting payment…', true);
        const payment = await ApiService.initiateMobilePayment({
          method: order.paymentMethod,
          phone: order.phone,
          amount: order.amount,
          currency: order.currency,
          rechargeReference: reservation.agentReference
        });
        if (payment.status === 'FAILED') throw new Error(payment.message || 'Payment was declined.');
        if (payment.status !== 'SUCCESS') {
          show((payment.message ?? 'Awaiting provider confirmation.') + ' Track in Vault using Reference ' + reservation.agentReference + '.', false, 'AWAITING_PROVIDER');
          return;
        }
        show('Confirming settlement…', true);
        result = await rechargeRepository.completeRecharge(reservation, input);
      }

      const outcome = classifyPurchaseOutcome(result, productId);
      if (outcome.kind === 'DELIVERED' || outcome.kind === 'FULFILLMENT_PENDING') {
        setState({ visible: false, running: false, message: '' });
        onSuccess(result);
        return;
      }

      const warnSuffix = outcome.storageWarning ? ' ' + outcome.storageWarning : '';
      show(`${outcome.headline}: ${outcome.detail}${warnSuffix}`, false, outcome.kind);
    } catch (error) {
      const outcome = classifyPurchaseError(error as { status?: number; code?: string; message?: string }, pendingReference);
      show(`${outcome.headline}: ${outcome.detail}`, false, outcome.kind);
    } finally {
      busy.current = false;
    }
  };
  return { ...state, start, dismiss };
}

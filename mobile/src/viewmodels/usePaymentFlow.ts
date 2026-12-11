import { useRef, useState } from 'react';
import { ApiService, rechargeRepository } from '../data/repositories/rechargeRepository';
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
  const [state, setState] = useState<{ message: string; running: boolean; visible: boolean }>({ message: '', running: false, visible: false });
  const dismiss = () => setState(current => current.running ? current : { ...current, visible: false });

  const start = async (order: PaymentOrder) => {
    if (busy.current) return;
    busy.current = true;
    setState({ visible: true, running: true, message: 'Submitting your order…' });
    const input = { productId: order.isZesa ? (order.currency === 'USD' ? 41 : 24) : (order.currency === 'USD' ? 100 : 200),
      target: order.target, amount: order.amount, currency: order.currency, notifyNumber: order.phone };
    const show = (message: string, running = false) => setState({ visible: true, running, message });
    try {
      let result: RechargeResult;
      if (order.paymentMethod === 'Wallet') result = await rechargeRepository.recharge(input);
      else {
        if (!order.phone) throw new Error('A mobile number is required for payment.');
        const reservation = await rechargeRepository.reserveRecharge(input);
        if (reservation.status !== 'RESERVED') {
          show('Check the Vault for settlement status. Reference ' + reservation.agentReference);
          return;
        }
        show('Requesting payment…', true);
        const payment = await ApiService.initiateMobilePayment({ method: order.paymentMethod, phone: order.phone,
          amount: order.amount, currency: order.currency, rechargeReference: reservation.agentReference });
        if (payment.status === 'FAILED') throw new Error(payment.message || 'Payment was declined.');
        if (payment.status !== 'SUCCESS') {
          show((payment.message ?? 'Awaiting provider confirmation.') + ' Check the Vault with reference ' + reservation.agentReference + '.');
          return;
        }
        show('Confirming settlement…', true);
        result = await rechargeRepository.completeRecharge(reservation, input);
      }
      if (result.status !== 'SUCCESS' || (order.isZesa && !result.token)) {
        show('Check the Vault for the final result. Reference ' + result.agentReference);
        return;
      }
      setState({ visible: false, running: false, message: '' });
      onSuccess(result);
    } catch (error) {
      show(error instanceof Error ? error.message : 'The order could not be confirmed.');
    } finally {
      busy.current = false;
    }
  };
  return { ...state, start, dismiss };
}

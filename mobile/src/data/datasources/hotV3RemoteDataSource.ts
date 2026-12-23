import { productionBuild } from '../../core/config/endpoints';
import { api } from '../../core/http/apiClient';
import type { PaymentMethod, RechargeInput, RechargeResult, StockAccountItem } from '../../domain/entities/recharge';

export const hotV3 = {
  statusOnlyOutbox: productionBuild,
  async methods() { return (await api.get<unknown>('/payments/methods')).data; },
  async accounts() { return (await api.get<{ accounts: StockAccountItem[] }>('/account/balance')).data.accounts; },
  async products() { return (await api.get('/products')).data.products; },
  async stock(id: number) { return (await api.get(`/stock/${id}`)).data.stock; },
  async bundles() { return (await api.get('/bundles')).data.bundles; },
  async customer(id: number, target: string) { return (await api.get(`/customer/${id}/${encodeURIComponent(target)}`)).data.customer; },
  async estimate(amount: number) { return (await api.get(`/zesa/estimate?amount=${amount}`)).data; },
  async recharge(input: RechargeInput & { agentReference: string }) {
    return (await api.post<{ recharge: RechargeResult }>('/recharge', input)).data.recharge;
  },
  async reserve(input: RechargeInput & { agentReference: string }) {
    return (await api.post<{ reservation: RechargeResult }>('/recharge/reserve', input)).data.reservation;
  },
  async complete(agentReference: string) {
    return (await api.post<{ recharge: RechargeResult }>('/recharge/complete', { agentReference })).data.recharge;
  },
  async transaction(reference: string) { return (await api.get(`/transactions/${encodeURIComponent(reference)}`)).data.transaction; },
  async transactions() { return (await api.get('/transactions')).data.transactions; },
  async analytics(params?: { from?: string; to?: string }) {
    const query = new URLSearchParams();
    if (params?.from) query.set('from', params.from);
    if (params?.to) query.set('to', params.to);
    const qs = query.toString();
    const res = qs ? await api.get(`/analytics?${qs}`) : await api.get('/analytics');
    return res.data.analytics;
  },
  async agentMetrics() { return (await api.get('/agent/metrics')).data.metrics; },
  async invoice(payload: unknown) { return (await api.post('/fiscal/invoice', payload)).data.fiscal; },
  async payment(payload: {
    paymentMethod: PaymentMethod;
    phoneNumber: string;
    amount: number;
    currency: string;
    rechargeReference?: string;
    purpose?: 'deposit';
    idempotencyKey?: string;
  }) {
    return (await api.post('/payments/initiate', payload)).data;
  }
};

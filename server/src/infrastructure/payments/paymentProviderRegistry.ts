import type { Config } from '../../config';
import type { PaymentMethodType } from '../../domain/entities/ledger';

export interface PaymentProviderAvailability {
  method: PaymentMethodType;
  available: boolean;
  mode: 'LIVE_PROVIDER' | 'SANDBOX_SIMULATED' | 'UNCONFIGURED';
  reason?: string;
  requiresAsyncCallback: boolean;
}

export interface ProviderCollectionRequest {
  orderId: string;
  amount: number;
  currency: 'USD' | 'ZiG';
  phoneNumber: string;
  purpose: 'deposit' | 'recharge_settlement';
}

export interface ProviderCollectionResponse {
  accepted: boolean;
  status: 'SUCCESS' | 'PENDING' | 'FAILED';
  providerReference: string;
  message: string;
}

export interface IPaymentProviderAdapter {
  readonly method: PaymentMethodType;
  readonly requiresAsyncCallback: boolean;
  getAvailability(config: Config, isSandboxPreview: boolean): PaymentProviderAvailability;
  initiateCollection(req: ProviderCollectionRequest, config: Config, isSandboxPreview: boolean): Promise<ProviderCollectionResponse>;
}

// Configuration and webhook secrets alone cannot initiate a merchant collection.
const rails: PaymentMethodType[] = ['Wallet', 'EcoCash', 'OneMoney', 'InnBucks', 'Card'];
const REGISTRY = rails.map((method): IPaymentProviderAdapter => ({
  method,
  requiresAsyncCallback: method !== 'Wallet',
  getAvailability(config, isSandboxPreview) {
    const preview = isSandboxPreview && !config.restricted;
    const wallet = method === 'Wallet' && !config.restricted;
    const available = preview || wallet;
    return {
      method, available, requiresAsyncCallback: method !== 'Wallet',
      mode: preview ? 'SANDBOX_SIMULATED' : wallet ? 'LIVE_PROVIDER' : 'UNCONFIGURED',
      ...(!available ? { reason: method === 'Wallet'
        ? 'Wallet purchases require an active pilot and an authorized account.'
        : method + ' collections are unavailable until the merchant integration is verified.' } : {})
    };
  },
  async initiateCollection(req, config, isSandboxPreview) {
    if (config.restricted || !isSandboxPreview || method === 'Wallet') {
      throw new Error('Merchant collection is unavailable.');
    }
    return {
      accepted: true, status: 'SUCCESS', providerReference: req.orderId,
      message: 'Sandbox ' + method + ' payment recorded.'
    };
  }
}));

export function listPaymentProviderAvailability(config: Config, isSandboxPreview: boolean): PaymentProviderAvailability[] {
  return REGISTRY.map(adapter => adapter.getAvailability(config, isSandboxPreview));
}

export function getPaymentProviderAdapter(method: PaymentMethodType): IPaymentProviderAdapter | undefined {
  return REGISTRY.find(adapter => adapter.method === method);
}

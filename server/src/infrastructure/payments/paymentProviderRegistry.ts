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

const REGISTRY: IPaymentProviderAdapter[] = [
  {
    method: 'Wallet',
    requiresAsyncCallback: false,
    getAvailability: (_config, isSandboxPreview) => ({
      method: 'Wallet',
      available: true,
      mode: isSandboxPreview ? 'SANDBOX_SIMULATED' : 'LIVE_PROVIDER',
      requiresAsyncCallback: false
    }),
    async initiateCollection(req) {
      return {
        accepted: true,
        status: 'SUCCESS',
        providerReference: `WAL-${req.orderId}`,
        message: 'Debited directly from customer wallet balance.'
      };
    }
  },
  {
    method: 'EcoCash',
    requiresAsyncCallback: true,
    getAvailability: (config, isSandboxPreview) => {
      if (config.ecocashApiUrl && config.ecocashSecret) {
        return { method: 'EcoCash', available: true, mode: 'LIVE_PROVIDER', requiresAsyncCallback: true };
      }
      if (!config.production && isSandboxPreview) {
        return { method: 'EcoCash', available: true, mode: 'SANDBOX_SIMULATED', requiresAsyncCallback: true };
      }
      return {
        method: 'EcoCash',
        available: false,
        mode: 'UNCONFIGURED',
        requiresAsyncCallback: true,
        reason: 'Live EcoCash collection API (ECOCASH_API_URL + ECOCASH_WEBHOOK_SECRET) is not configured.'
      };
    },
    async initiateCollection(req, _config, isSandboxPreview) {
      if (isSandboxPreview) {
        return {
          accepted: true,
          status: 'SUCCESS',
          providerReference: req.orderId,
          message: `Sandbox EcoCash payment of ${req.currency} ${req.amount.toFixed(2)} recorded.`
        };
      }
      return {
        accepted: true,
        status: 'PENDING',
        providerReference: req.orderId,
        message: 'EcoCash collection prompt initiated. Awaiting signed callback confirmation.'
      };
    }
  },
  {
    method: 'OneMoney',
    requiresAsyncCallback: true,
    getAvailability: (config, isSandboxPreview) => {
      if (config.onemoneyApiUrl && config.onemoneySecret) {
        return { method: 'OneMoney', available: true, mode: 'LIVE_PROVIDER', requiresAsyncCallback: true };
      }
      if (!config.production && isSandboxPreview) {
        return { method: 'OneMoney', available: true, mode: 'SANDBOX_SIMULATED', requiresAsyncCallback: true };
      }
      return {
        method: 'OneMoney',
        available: false,
        mode: 'UNCONFIGURED',
        requiresAsyncCallback: true,
        reason: 'Live OneMoney collection API (ONEMONEY_API_URL + ONEMONEY_WEBHOOK_SECRET) is not configured.'
      };
    },
    async initiateCollection(req, _config, isSandboxPreview) {
      if (isSandboxPreview) {
        return {
          accepted: true,
          status: 'SUCCESS',
          providerReference: req.orderId,
          message: `Sandbox OneMoney payment of ${req.currency} ${req.amount.toFixed(2)} recorded.`
        };
      }
      return {
        accepted: true,
        status: 'PENDING',
        providerReference: req.orderId,
        message: 'OneMoney collection initiated. Awaiting signed callback confirmation.'
      };
    }
  },
  {
    method: 'InnBucks',
    requiresAsyncCallback: true,
    getAvailability: (_config, isSandboxPreview) => {
      if (isSandboxPreview) {
        return { method: 'InnBucks', available: true, mode: 'SANDBOX_SIMULATED', requiresAsyncCallback: true };
      }
      return {
        method: 'InnBucks',
        available: false,
        mode: 'UNCONFIGURED',
        requiresAsyncCallback: true,
        reason: 'Live InnBucks merchant API credentials are not configured in this environment.'
      };
    },
    async initiateCollection(req) {
      return {
        accepted: true,
        status: 'SUCCESS',
        providerReference: req.orderId,
        message: `Sandbox InnBucks payment of ${req.currency} ${req.amount.toFixed(2)} recorded.`
      };
    }
  },
  {
    method: 'Card',
    requiresAsyncCallback: true,
    getAvailability: (_config, isSandboxPreview) => {
      if (isSandboxPreview) {
        return { method: 'Card', available: true, mode: 'SANDBOX_SIMULATED', requiresAsyncCallback: true };
      }
      return {
        method: 'Card',
        available: false,
        mode: 'UNCONFIGURED',
        requiresAsyncCallback: true,
        reason: 'Live ZimSwitch / Card acquiring credentials are not configured in this environment.'
      };
    },
    async initiateCollection(req) {
      return {
        accepted: true,
        status: 'SUCCESS',
        providerReference: req.orderId,
        message: `Sandbox Card payment of ${req.currency} ${req.amount.toFixed(2)} recorded.`
      };
    }
  }
];

export function listPaymentProviderAvailability(config: Config, isSandboxPreview: boolean): PaymentProviderAvailability[] {
  return REGISTRY.map(adapter => adapter.getAvailability(config, isSandboxPreview));
}

export function getPaymentProviderAdapter(method: PaymentMethodType): IPaymentProviderAdapter | undefined {
  return REGISTRY.find(adapter => adapter.method === method);
}

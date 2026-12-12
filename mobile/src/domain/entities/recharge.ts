export interface StoredToken {
  id: string;
  agentReference?: string;
  type: 'ZESA' | 'AIRTIME' | 'BUNDLE' | 'PIN' | 'TELONE' | 'NYARADZO';
  target: string;
  customerName?: string;
  amount: number;
  currency: 'USD' | 'ZiG';
  token?: string;
  pin?: string;
  pinSerial?: string;
  kwh?: number;
  receiptNumber: string;
  status?: 'SUCCESS' | 'FAILED' | 'RESERVED' | 'PENDING';
  message?: string;
  timestamp: string;
  vatAmount?: number;
  productId?: number;
  meterSerial?: string;
  syncStatus?: 'SYNCED' | 'QUEUED_OFFLINE';
}

export interface StockAccountItem {
  accountTypeId: number;
  name: string;
  balance: number;
  currency: 'USD' | 'ZiG';
  isUtility: boolean;
  taxRule: string;
}

export interface QueuedTransaction {
  id: string;
  payload: RechargeInput & { agentReference: string };
  createdAt: string;
  retryCount: number;
}

export interface SavedMeter {
  id: string;
  nickname: string;
  meterNumber: string;
  customerName: string;
  address: string;
  estRemainingKwh: number;
  lifelineEligible: boolean;
  selectedForBatch?: boolean;
  batchAmount?: number;
}

export interface AgentMetrics {
  isAgentMode: boolean;
  floatBalanceUsd: number;
  floatBalanceZig: number;
  commissionsEarnedUsd: number;
  todaySalesCount: number;
  tillNumber: string;
  commissionRates: {
    airtime: string;
    zesa: string;
  };
}

export interface AnalyticsSummary {
  totalSpentUsd: number;
  totalSpentZig: number;
  zesaTotalUsd: number;
  airtimeTotalUsd: number;
  bundlesTotalUsd: number;
  monthlySavingsLifeline: number;
  topMeter: string;
  teloneTotal: CurrencyTotals;
  nyaradzoTotal: CurrencyTotals;
}

export type Currency = 'USD' | 'ZiG';
export type CurrencyTotals = Record<Currency, number>;
export type PaymentMethod = 'EcoCash' | 'OneMoney' | 'InnBucks' | 'Card' | 'Wallet';
export type PaymentRailType = 'EcoCash' | 'OneMoney' | 'InnBucks' | 'Wallet';

export interface CarrierInfo {
  name: string;
  color: string;
  productId: number;
  code: string;
}

export interface RechargeInput {
  productId: number;
  target: string;
  amount: number;
  currency: Currency;
  customerSMS?: string;
  productCode?: string;
  notifyNumber?: string;
  rechargeOptions?: Record<string, string | boolean>;
}
export interface RechargeResult extends Omit<StoredToken, 'id' | 'type' | 'receiptNumber'> {
  reference: string;
  agentReference: string;
  status: NonNullable<StoredToken['status']>;
  receiptNumber?: string;
}

import type { AccountCategory } from '../domain/entities/session';
export interface UserProfile {
  accountType?: AccountCategory;
  id: string;
  name: string;
  phone: string;
  email: string;
  walletBalanceUsd: number;
  walletBalanceZig: number;
  fullName?: string;
  phoneNumber?: string;
  institution?: string;
  role?: string;
  createdAt?: string;
  lastLogin?: string;
}

export type CurrencyType = 'USD' | 'ZiG';

export interface StockAccountBalance {
  accountTypeId: number;
  name: string;
  balance: number;
  currency: CurrencyType;
  isUtility: boolean;
  taxRule: string;
}

export interface ProductOptionDef {
  name: string;
  parameterType: string;
  description: string;
}

export interface ProductCatalogItem {
  productId: number;
  name: string;
  accountTypeId: number;
  category: string;
  currency: CurrencyType;
  network?: string;
  networkPrefix?: string;
  minimumRecharge: number;
  maxRecharge: number;
  targetType: string;
  targetInfo: string;
  requiredOptions?: ProductOptionDef[];
}

export interface StockCatalogItem {
  productId: number;
  name: string;
  productCode: string;
  description: string;
  amount: number;
  currency: CurrencyType;
  walletTypeId: number;
}

export interface ZesaTariff {
  kwh: number;
  tariffTier: string;
  costBreakdown: {
    tier1Cost: number;
    tier2Cost: number;
    vat: number;
    reaLevy: number;
    totalUnits: number;
  };
}

export interface StoredToken {
  id: string;
  agentReference?: string;
  type: 'ZESA' | 'AIRTIME' | 'BUNDLE' | 'PIN' | 'TELONE' | 'NYARADZO';
  target: string;
  customerName?: string;
  amount: number;
  currency: CurrencyType;
  token?: string;
  pin?: string;
  pinSerial?: string;
  kwh?: number;
  receiptNumber: string;
  status?: 'SUCCESS' | 'FAILED' | 'RESERVED' | 'PENDING';
  message?: string;
  timestamp: string;
}

export interface AirtimeProduct {
  productId: number;
  brand: string;
  carrier: 'Econet' | 'NetOne' | 'Telecel';
  name: string;
  currency: CurrencyType;
  minAmount: number;
  maxAmount: number;
  step: number;
}

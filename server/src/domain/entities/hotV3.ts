export interface RequiredProductOption {
  name: string;
  parameterType: string;
  description: string;
}

export interface Product {
  productId: number;
  name: string;
  accountTypeId: number;
  category: 'Airtime' | 'Data & Bundles' | 'Electricity' | 'Broadband' | 'Insurance' | 'PIN Voucher';
  currency: 'USD' | 'ZiG';
  network?: 'Econet' | 'NetOne' | 'Telecel' | 'ZETDC' | 'TelOne' | 'Nyaradzo' | 'Universal';
  networkPrefix?: string;
  minimumRecharge: number;
  maxRecharge: number;
  targetType: string;
  targetInfo: string;
  requiredOptions?: RequiredProductOption[];
  metaData?: Record<string, string>;
}

export interface StockAccountBalance {
  accountTypeId: number;
  name: string;
  balance: number;
  currency: 'USD' | 'ZiG';
  isUtility: boolean;
  taxRule: string;
}

export interface StockItem {
  productId: number;
  name: string;
  productCode: string;
  description: string;
  amount: number;
  currency: 'USD' | 'ZiG';
  walletTypeId: number;
}

export interface CustomerVerification {
  productId: number;
  accountNumber: string;
  customerName: string;
  address?: string;
  meterType?: string;
  balance?: number;
  currency?: string;
  isValid: boolean;
}

export interface RechargeRequest {
  agentReference: string;
  productId: number;
  target: string;
  amount: number;
  currency: 'USD' | 'ZiG';
  customerSMS?: string;
  productCode?: string; // For data bundles or TelOne/PIN stock
  notifyNumber?: string; // Required for ZETDC, Nyaradzo, TelOne
  rechargeOptions?: {
    makeReservation?: boolean;
    sendReservationSMSToCustomer?: boolean;
    productCode?: string;
    notifyNumber?: string;
  };
}

export interface RechargeResponse {
  reference: string;
  agentReference: string;
  rechargeId?: number;
  status: 'SUCCESS' | 'RESERVED' | 'FAILED' | 'PENDING';
  message: string;
  amount: number;
  discount?: number;
  currency: 'USD' | 'ZiG';
  target: string;
  timestamp: string;
  // ZESA & PIN Specific Fields
  token?: string; // 20-digit ZESA token e.g. 4921-8832-1094-5531-2849
  pin?: string; // Voucher PIN for PIN-based airtime/EVD products
  pinSerial?: string;
  kwh?: number; // e.g. 114.5
  units?: string;
  receiptNumber?: string;
  customerName?: string;
  debtDeduction?: number;
  // Carrier & Stock Account Specific Fields
  carrierReference?: string;
  initialBalance?: number;
  finalBalance?: number;
  stockAccount?: {
    accountTypeId: number;
    name: string;
    balance: number;
  };
  rechargeData?: Record<string, any>;
}

export interface PaymentInitiationRequest {
  rechargeReference: string;
  amount: number;
  currency: 'USD' | 'ZiG';
  paymentMethod: 'EcoCash' | 'OneMoney' | 'InnBucks' | 'Card' | 'Wallet';
  phoneNumber: string;
}

export interface PaymentStatusResponse {
  paymentReference: string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED';
  method: string;
  amount: number;
  currency: 'USD' | 'ZiG';
  transactionId?: string;
}

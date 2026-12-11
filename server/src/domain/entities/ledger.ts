export interface DbUser {
  id: string;
  name: string;
  phone: string;
  email: string;
  pinHash: string;
  salt: string;
  pinIterations?: number;
  accountType?: string;
  nationalId?: string;
  canReconcile?: boolean;
  failedAttempts?: number;
  lockedUntil?: number;
  stockBalances?: number[];
  walletBalanceUsd: number;
  walletBalanceZig: number;
  createdAt: string;
  lastLogin: string;
}

export interface DbTransaction {
  id: string;
  userId?: string;
  reference: string;
  agentReference: string;
  productId: number;
  productName: string;
  target: string;
  customerName?: string;
  amount: number;
  currency: 'USD' | 'ZiG';
  token?: string;
  pin?: string;
  pinSerial?: string;
  kwh?: number;
  receiptNumber: string;
  status: 'SUCCESS' | 'PENDING' | 'FAILED' | 'RESERVED';
  message?: string;
  timestamp: string;
  vatAmount: number;
  accountTypeId?: number;
  vatRate?: number;
  paymentRail?: string;
}

export interface DbReservation {
  reference: string;
  productId: number;
  target: string;
  amount: number;
  currency: 'USD' | 'ZiG';
  reservedAt: string;
  expiresAt: string;
  status: 'RESERVED' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED';
}

export interface DbAuditLog {
  id: string;
  timestamp: string;
  endpoint: string;
  method: string;
  statusCode: number;
  ip?: string;
  durationMs: number;
  correlationId?: string;
}

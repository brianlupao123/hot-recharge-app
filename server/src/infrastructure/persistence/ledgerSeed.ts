import type { LedgerState } from './ledgerStore';
import { hashPin } from '../security/pinCrypto';

export function ledgerSeed(isPreview: boolean): LedgerState {
  if (!isPreview) {
    const now = new Date().toISOString();
    return { users: [], transactions: [], reservations: [], auditLogs: [], attempts: {}, idempotency: {}, fiscalInvoices: {}, meta: { initializedAt: now, lastUpdated: now, version: '3' } };
  }

  const digest = hashPin('1234');
  const seed: LedgerState = {
    users: [
      {
        id: 'USR-AU-001',
        name: 'Brian Lupao',
        phone: '0784529134',
        email: 'lupaobrian98@gmail.com',
        ...digest,
        canReconcile: true,
        walletBalanceUsd: 142.50,
        walletBalanceZig: 2850.00,
        createdAt: new Date().toISOString(),
        lastLogin: new Date().toISOString()
      }
    ],
    transactions: [
      {
        id: 'TXN-HOT-9948201',
        userId: 'USR-AU-001',
        reference: 'HOT-TXN-9948201',
        agentReference: 'AGY-AU-448',
        productId: 41,
        productName: 'ZETDC Prepaid Electricity (USD)',
        target: '04192837461',
        customerName: 'Brian Lupao',
        amount: 20.0,
        currency: 'USD',
        token: '4921-8832-1094-5531-2849',
        kwh: 114.5,
        receiptNumber: 'REC-9948201',
        status: 'SUCCESS',
        timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
        accountTypeId: 4,
        vatRate: 0,
        vatAmount: 0,
        paymentRail: 'EcoCash USD'
      },
      {
        id: 'TXN-HOT-9948202',
        userId: 'USR-AU-001',
        reference: 'HOT-TXN-9948202',
        agentReference: 'AGY-AU-449',
        productId: 101,
        productName: 'Econet Mobile Airtime (USD)',
        target: '0784529134',
        customerName: 'Brian Lupao',
        amount: 5.0,
        currency: 'USD',
        receiptNumber: 'REC-9948202',
        status: 'SUCCESS',
        timestamp: new Date(Date.now() - 86400000).toISOString(),
        accountTypeId: 3,
        vatRate: 0.15,
        vatAmount: 0.65,
        paymentRail: 'OneMoney'
      }
    ],
    reservations: [],
    auditLogs: [],
    attempts: {},
    idempotency: {},
    fiscalInvoices: {},
    meta: {
      initializedAt: new Date().toISOString(),
      lastUpdated: new Date().toISOString(),
      version: '2.0.0-enterprise'
    }
  };
  return seed;
}

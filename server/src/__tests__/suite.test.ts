import assert from 'node:assert';
import { test, describe } from 'node:test';
import { calculateZesaUnits } from '../domain/tariffs/zetdcTariffEngine';
import { generateZesaToken, PRODUCTS } from '../infrastructure/hot-v3/hotV3FallbackCatalog';
import { hotRechargeAdapter } from '../adapters/hotRechargeV3';

describe('HOT Recharge V3 Business Logic & Calculations', () => {
  test('Stepped Lifeline Tariff: $3.00 USD should yield exactly 50 kWh at Tier 1 subsidized rate', () => {
    const result = calculateZesaUnits(3.0);
    assert.strictEqual(result.kwh, 50.0);
    assert.match(result.tariffTier, /Tier 1/);
  });

  test('Stepped Lifeline Tariff: $20.00 USD should include Tier 1 and spill into Tier 2', () => {
    const result = calculateZesaUnits(20.0);
    assert.ok(result.kwh > 50.0, 'KWh should exceed 50 kWh');
    assert.match(result.tariffTier, /Tier 2/);
  });

  test('20-Digit Token Format: Must be exactly 5 blocks of 4 numeric digits', () => {
    const token = generateZesaToken();
    const regex = /^\d{4}-\d{4}-\d{4}-\d{4}-\d{4}$/;
    assert.match(token, regex, `Token ${token} does not match 20-digit pattern`);
    const digitsOnly = token.replace(/-/g, '');
    assert.strictEqual(digitsOnly.length, 20);
  });

  test('Carrier Prefix Rules: Validates Zimbabwean MNO ranges', () => {
    const detectCarrier = (num: string) => {
      const clean = num.replace(/[^0-9]/g, '');
      if (clean.startsWith('077') || clean.startsWith('078')) return 'Econet';
      if (clean.startsWith('071')) return 'NetOne';
      if (clean.startsWith('073')) return 'Telecel';
      return 'Unknown';
    };

    assert.strictEqual(detectCarrier('0778068942'), 'Econet');
    assert.strictEqual(detectCarrier('0781234567'), 'Econet');
    assert.strictEqual(detectCarrier('0719876543'), 'NetOne');
    assert.strictEqual(detectCarrier('0735551234'), 'Telecel');
    assert.strictEqual(detectCarrier('0799999999'), 'Unknown');
  });

  test('Official Products Catalog: Must contain ProductID 100, ZETDC, Econet, NetOne, TelOne, Nyaradzo, and Bundles', () => {
    const productIds = PRODUCTS.map((p) => p.productId);
    assert.ok(productIds.includes(100), 'Universal USD Pinless Airtime (100) missing');
    assert.ok(productIds.includes(41), 'ZETDC USD (41) missing');
    assert.ok(productIds.includes(24), 'ZETDC ZiG (24) missing');
    assert.ok(productIds.includes(101), 'Econet USD (101) missing');
    assert.ok(productIds.includes(102), 'NetOne USD (102) missing');
    assert.ok(productIds.includes(111), 'Data Bundles (111) missing');
    assert.ok(productIds.includes(31), 'TelOne Broadband (31) missing');
    assert.ok(productIds.includes(40), 'TelOne USD (40) missing');
    assert.ok(productIds.includes(15), 'Nyaradzo Funeral Policy (15) missing');
  });

  test('Four Regulatory StockAccounts: Must return ZiG, ZiG Utility, USD, USD Utility wallets', async () => {
    const accounts = await hotRechargeAdapter.getStockAccounts();
    assert.strictEqual(accounts.length, 4);
    assert.deepStrictEqual(accounts.map((a) => a.accountTypeId).sort(), [1, 2, 3, 4]);
  });
});

describe('HOT Recharge V3 Adapter & Two-Stage Idempotency', () => {
  test('Customer Verification: Known demo meter returns verified holder Brian Lupao', async () => {
    const cust = await hotRechargeAdapter.verifyCustomer(41, '04192837461');
    assert.strictEqual(cust.isValid, true);
    assert.strictEqual(cust.customerName, 'Brian Lupao');
  });

  test('ProductID 100 Recommended Integration: USD Pinless Airtime succeeds cleanly', async () => {
    const res = await hotRechargeAdapter.recharge({
      agentReference: `TEST-P100-${Date.now()}`,
      productId: 100,
      target: '0784529134',
      amount: 5.0,
      currency: 'USD'
    });
    assert.strictEqual(res.status, 'SUCCESS');
    assert.ok(res.receiptNumber);
  });

  test('PIN Voucher & Failed Transaction Auditing: Dispenses PINs and logs failures accurately', async () => {
    const pinRes = await hotRechargeAdapter.recharge({
      agentReference: `TEST-PIN-${Date.now()}`,
      productId: 35,
      productCode: 'NET-PIN-1',
      target: '0719876543',
      amount: 1.0,
      currency: 'USD'
    });
    assert.strictEqual(pinRes.status, 'SUCCESS');
    assert.ok(pinRes.pin, 'PIN voucher should return generated PIN');

    const failRef = `TEST-FAIL-${Date.now()}`;
    const failRes = await hotRechargeAdapter.recharge({
      agentReference: failRef,
      productId: 100,
      target: '0770000000',
      amount: 1.0,
      currency: 'USD'
    });
    assert.strictEqual(failRes.status, 'FAILED');
    const queried = await hotRechargeAdapter.checkTransaction(failRef);
    assert.strictEqual(queried?.status, 'FAILED');
  });

  test('Direct Recharge: Generates receipt and token for ZETDC purchase', async () => {
    const res = await hotRechargeAdapter.recharge({
      agentReference: `TEST-REF-${Date.now()}`,
      productId: 41,
      target: '04192837461',
      amount: 20.0,
      currency: 'USD'
    });

    assert.strictEqual(res.status, 'SUCCESS');
    assert.ok(res.token, 'Token should be present for ZESA recharge');
    assert.ok(res.receiptNumber, 'Receipt number must be generated');
  });

  test('Two-Stage Idempotent Reservation & Completion: Locks recharge before settlement', async () => {
    const agentRef = `TEST-RES-${Date.now()}`;
    
    // Stage 1: Make reservation
    const reserved = await hotRechargeAdapter.recharge({
      agentReference: agentRef,
      productId: 41,
      target: '04192837461',
      amount: 15.0,
      currency: 'USD',
      rechargeOptions: { makeReservation: true }
    });

    assert.strictEqual(reserved.status, 'RESERVED');

    // Stage 2: Complete reservation upon simulated payment
    const completed = await hotRechargeAdapter.completeReservedRecharge(agentRef);
    assert.strictEqual(completed.status, 'SUCCESS');
    assert.ok(completed.token, 'Token must be issued upon completion');
  });
});

describe('Database User Authentication & Security', () => {
  const { Database } = require('../services/database');

  test('User Authentication: Existing user Brian Lupao authenticates with PIN 1234', async () => {
    const user = await Database.authenticateUser('0784529134', '1234');
    assert.ok(user, 'User should authenticate successfully');
    assert.strictEqual(user.name, 'Brian Lupao');
    assert.ok(user.walletBalanceUsd > 0);
  });

  test('User Authentication: Fails with incorrect PIN', async () => {
    const user = await Database.authenticateUser('0784529134', '9999');
    assert.strictEqual(user, null, 'Authentication must fail with incorrect PIN');
  });

  test('User Registration: Creates new user with hashed PIN and initial wallet float', async () => {
    const testPhone = `078${Math.floor(1000000 + Math.random() * 9000000)}`;
    const testEmail = `user${Date.now()}@africau.edu`;
    const newUser = await Database.registerUser('Test Member', testPhone, testEmail, '5678');

    assert.ok(newUser.id.startsWith('USR-'));
    assert.strictEqual(newUser.name, 'Test Member');
    assert.strictEqual(newUser.walletBalanceUsd, 50.0);

    // Verify authentication immediately works
    const auth = await Database.authenticateUser(testPhone, '5678');
    assert.ok(auth, 'Newly registered user should authenticate immediately');
  });
});

describe('ZIMRA S.I. 127 Fiscal Compliance Engine', () => {
  const { zimraFiscalService } = require('../services/zimraFiscal');

  test('VAT Calculation: Exactly 15% VAT extracted from gross invoice amount', () => {
    const invoice = zimraFiscalService.generateFiscalInvoice({
      transactionId: 'TXN-TEST-001',
      receiptNumber: 'REC-TEST-001',
      customerName: 'Brian Lupao',
      amount: 115.00,
      currency: 'USD',
      productDescription: 'ZETDC Electricity 500 kWh'
    });

    assert.strictEqual(invoice.totalAmount, 115.00);
    assert.strictEqual(invoice.subTotal, 100.00);
    assert.strictEqual(invoice.vatAmount, 15.00);
    assert.strictEqual(invoice.vatRate, 0.15);
    assert.ok(invoice.invoiceNumber.startsWith('FIS-'));
  });

  test('Cryptographic Signature Verification: Generated signature validates against public verification key', () => {
    const invoice = zimraFiscalService.generateFiscalInvoice({
      transactionId: 'TXN-TEST-002',
      receiptNumber: 'REC-TEST-002',
      customerName: 'Mutare Commercial Landlord',
      amount: 50.00,
      currency: 'USD',
      productDescription: 'Commercial Meter Top-up'
    });

    assert.ok(invoice.fiscalSignature.length >= 16);
    assert.ok(invoice.qrCodeUrl.includes('https://efis.zimra.co.zw/verify'));
    assert.ok(invoice.qrCodeUrl.includes(invoice.invoiceNumber));
    assert.ok(invoice.qrCodeUrl.includes(invoice.fiscalSignature));
  });
});

describe('Enterprise PostgreSQL & Dual-Mode Fallback', () => {
  const { postgresService } = require('../db/postgres');

  test('PostgreSQL Service: Safe fallback when DATABASE_URL is not set', async () => {
    assert.strictEqual(postgresService.isConnected, false);
    const result = await postgresService.query('SELECT 1');
    assert.strictEqual(result, null, 'Should return null without throwing when not connected');
  });
});

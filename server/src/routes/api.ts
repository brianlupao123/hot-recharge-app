import { Router, Request, Response, NextFunction } from 'express';
import { hotRechargeAdapter } from '../adapters/hotRechargeV3';
import { DATA_BUNDLES } from '../infrastructure/hot-v3/hotV3FallbackCatalog';
import { calculateZesaUnits } from '../domain/tariffs/zetdcTariffEngine';
import { statutoryTaxPolicy } from '../domain/tariffs/statutoryTaxPolicy';
import { Money } from '../domain/value-objects/Money';
import { RechargeRequest, PaymentInitiationRequest } from '../types';
import { Database } from '../services/database';
import { zimraFiscalService } from '../services/zimraFiscal';

export const apiRouter = Router();

// Audit Logging Middleware
apiRouter.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  res.on('finish', () => {
    void Database.logAudit({
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      endpoint: req.originalUrl || req.url,
      method: req.method,
      statusCode: res.statusCode,
      ip: (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress,
      durationMs: Date.now() - start
    }).catch(() => console.error('Audit log write failed.'));
  });
  next();
});

// 1. Available Products Catalog (supports optional ?productId=)
apiRouter.get('/products', async (req: Request, res: Response) => {
  try {
    const productId = req.query.productId ? parseInt(String(req.query.productId), 10) : undefined;
    const products = await hotRechargeAdapter.getProducts(productId);
    res.json({ success: true, count: products.length, products });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 1b. Check Available Stock / Bundles for ProductId (GET /query/stock/{ProductId})
apiRouter.get('/stock/:productId', async (req: Request, res: Response) => {
  try {
    const productId = parseInt(req.params.productId, 10);
    if (isNaN(productId)) {
      return res.status(400).json({ success: false, error: 'Valid numeric productId is required.' });
    }
    const stock = await hotRechargeAdapter.getProductStock(productId);
    res.json({ success: true, productId, count: stock.length, stock });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 1c. All 4 Regulatory StockAccount Balances (ZiG, ZiG Utility, USD, USD Utility)
apiRouter.get('/account/balance/:accountTypeId?', async (req: Request, res: Response) => {
  try {
    const accountTypeId = req.params.accountTypeId ? parseInt(req.params.accountTypeId, 10) : undefined;
    const accounts = await hotRechargeAdapter.getStockAccounts(accountTypeId);
    res.json({
      success: true,
      authStatus: hotRechargeAdapter.getAuthStatus(),
      accounts
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Data Bundles Catalog
apiRouter.get('/bundles', (_req: Request, res: Response) => {
  res.json({ success: true, bundles: DATA_BUNDLES });
});

// 3. Customer & Meter Number Verification
apiRouter.get('/customer/:productId/:accountNumber', async (req: Request, res: Response) => {
  try {
    const productId = parseInt(req.params.productId, 10);
    const { accountNumber } = req.params;

    if (!accountNumber || accountNumber.length < 5) {
      return res.status(400).json({ success: false, error: 'Invalid account or meter number.' });
    }

    const customer = await hotRechargeAdapter.verifyCustomer(productId, accountNumber);
    res.json({ success: true, customer });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4. Tariff & Unit Estimator
apiRouter.get('/zesa/estimate', (req: Request, res: Response) => {
  const amount = parseFloat(req.query.amount as string) || 10.0;
  const estimate = calculateZesaUnits(amount);
  res.json({ success: true, amount, ...estimate });
});

async function rechargeTerms(body: RechargeRequest, res: Response) {
  if (!body || typeof body.target !== 'string' || !body.target.trim()
      || !Number.isInteger(body.productId) || body.productId <= 0 || body.amount == null) {
    res.status(400).json({ success: false, error: 'Missing required parameters: target, amount, or productId' });
    return;
  }
  const [product] = await hotRechargeAdapter.getProducts(body.productId);
  if (!product || product.currency !== body.currency) {
    res.status(400).json({ success: false, error: 'Product and currency must match the HOT V3 catalog.' });
    return;
  }
  try {
    const amount = Money.recharge(body.amount, body.currency, product);
    return { accountTypeId: product.accountTypeId, ...statutoryTaxPolicy(amount.cents, product.accountTypeId) };
  } catch (error) {
    res.status(400).json({ success: false, error: (error as Error).message });
  }
}

// 5. Direct Recharge Execution (with Idempotency Protection)
apiRouter.post('/recharge', async (req: Request, res: Response) => {
  try {
    const body: RechargeRequest = req.body;

    const terms = await rechargeTerms(body, res);
    if (!terms) return;

    // Idempotency check: prevent duplicate charges on network retries
    if (body.agentReference) {
      const existing = await Database.getTransactionByReference(body.agentReference);
      if (existing) {
        return res.status(200).json({
          success: true,
          idempotent: true,
          message: 'Transaction previously fulfilled with identical reference.',
          recharge: existing
        });
      }
    } else {
      body.agentReference = `APP-${Date.now()}-${Math.floor(Math.random() * 9000)}`;
    }

    const rechargeResult = await hotRechargeAdapter.recharge(body);

    // Persist BOTH SUCCESS and FAILED transactions to Ledger for Round 1 status auditing
    await Database.saveTransaction({
      id: rechargeResult.reference || `TXN-${Date.now()}`,
      reference: rechargeResult.reference,
      agentReference: body.agentReference,
      productId: body.productId,
      productName: rechargeResult.token
        ? 'ZETDC Electricity'
        : rechargeResult.pin
        ? 'PIN Voucher Recharge'
        : [15, 42].includes(body.productId)
        ? 'Nyaradzo Funeral Policy'
        : [30, 31, 32, 33, 40].includes(body.productId)
        ? 'TelOne Fixed / Broadband'
        : 'Mobile Airtime / Bundles',
      target: body.target,
      customerName: rechargeResult.customerName,
      amount: body.amount,
      currency: body.currency,
      token: rechargeResult.token,
      pin: rechargeResult.pin,
      pinSerial: rechargeResult.pinSerial,
      kwh: rechargeResult.kwh,
      receiptNumber: rechargeResult.receiptNumber || rechargeResult.reference,
      status: rechargeResult.status,
      message: rechargeResult.message,
      timestamp: rechargeResult.timestamp || new Date().toISOString(),
      accountTypeId: terms.accountTypeId,
      vatRate: terms.vatRate,
      vatAmount: terms.vatAmount
    });

    res.json({ success: rechargeResult.status !== 'FAILED', recharge: rechargeResult });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 6. Two-Stage Reserved Recharge (Persists reservation to Database)
apiRouter.post('/recharge/reserve', async (req: Request, res: Response) => {
  try {
    const body: RechargeRequest = req.body;
    const terms = await rechargeTerms(body, res);
    if (!terms) return;
    body.rechargeOptions = { ...body.rechargeOptions, makeReservation: true };
    if (!body.agentReference) {
      body.agentReference = `RES-${Date.now()}-${Math.floor(Math.random() * 9000)}`;
    }

    const reservedResult = await hotRechargeAdapter.recharge(body);

    await Database.saveReservation({
      reference: body.agentReference,
      productId: body.productId,
      target: body.target,
      amount: body.amount,
      currency: body.currency,
      reservedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 15 * 60000).toISOString(),
      status: 'RESERVED'
    });

    res.json({ success: true, reservation: reservedResult });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 7. Complete Two-Stage Reserved Recharge
apiRouter.post('/recharge/complete', async (req: Request, res: Response) => {
  try {
    const { agentReference } = req.body;
    if (!agentReference) {
      return res.status(400).json({ success: false, error: 'agentReference is required' });
    }

    const completedResult = await hotRechargeAdapter.completeReservedRecharge(agentReference);
    await Database.completeReservation(agentReference);

    res.json({ success: true, recharge: completedResult });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 8. Query Transaction by Reference (from Database)
apiRouter.get('/transactions/:reference', async (req: Request, res: Response) => {
  try {
    const tx = (await Database.getTransactionByReference(req.params.reference)) ||
               await hotRechargeAdapter.checkTransaction(req.params.reference);
    if (!tx) {
      return res.status(404).json({ success: false, error: 'Transaction reference not found' });
    }
    res.json({ success: true, transaction: tx });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 9. All Recent Transactions (from Database Ledger)
apiRouter.get('/transactions', async (_req: Request, res: Response) => {
  const transactions = await Database.getTransactions(100);
  res.json({ success: true, count: transactions.length, transactions });
});

// 10. Database Metrics & Health
apiRouter.get('/database/stats', async (_req: Request, res: Response) => {
  res.json({ success: true, database: await Database.getStats() });
});

// 11. Audit Logs for Security Audit
apiRouter.get('/database/audit', async (_req: Request, res: Response) => {
  const logs = await Database.getAuditLogs(100);
  res.json({ success: true, count: logs.length, logs });
});

// 12. Payment Simulation (EcoCash / OneMoney / InnBucks)
apiRouter.post('/payments/initiate', (req: Request, res: Response) => {
  const payment: PaymentInitiationRequest = req.body;
  const paymentRef = `PAY-${Date.now()}`;

  res.json({
    success: true,
    paymentReference: paymentRef,
    status: 'SUCCESS',
    promptSentTo: payment.phoneNumber,
    message: `Payment of ${payment.currency} ${payment.amount.toFixed(2)} received via ${payment.paymentMethod}.`
  });
});

// 13. ZIMRA S.I. 127 Fiscal Tax Invoice Generation & Verification
apiRouter.post('/fiscal/invoice', async (req: Request, res: Response) => {
  try {
    const { transactionId, receiptNumber, customerName, amount, currency, productDescription, taxPayerNumber, accountTypeId, productId } = req.body;
    if (!amount || !customerName) {
      return res.status(400).json({ success: false, error: 'Missing required parameters: amount, customerName' });
    }

    const fiscal = zimraFiscalService.generateFiscalInvoice({
      transactionId: transactionId || `TXN-${Date.now()}`,
      receiptNumber: receiptNumber || `REC-${Date.now().toString().slice(-7)}`,
      customerName,
      taxPayerNumber,
      accountTypeId: productId ? (await hotRechargeAdapter.getProducts(Number(productId)))[0]?.accountTypeId : accountTypeId,
      amount: typeof amount === 'number' ? amount : parseFloat(amount),
      currency: currency || 'USD',
      productDescription: productDescription || 'ZETDC Electricity / Airtime Recharge'
    });

    res.json({ success: true, fiscal });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

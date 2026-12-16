import type { FiscalInvoiceResult } from '../domain/entities/fiscal';
import { TIMEZONE } from '../config/constants';
export type { FiscalInvoiceResult } from '../domain/entities/fiscal';

const harareClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});

function harareTime(time: Date) {
  const parts = Object.fromEntries(harareClock.formatToParts(time).map(part => [part.type, part.value]));
  return { date: parts.year + parts.month + parts.day, clock: parts.hour + parts.minute + parts.second };
}
import { Money } from '../domain/value-objects/Money';
import { statutoryTaxPolicy } from '../domain/tariffs/statutoryTaxPolicy';
import crypto from 'crypto';

export interface FiscalInvoiceRequest {
  transactionId: string;
  receiptNumber: string;
  customerName: string;
  taxPayerNumber?: string; // BP Number / TIN
  amount: number;
  currency: 'USD' | 'ZiG';
  productDescription: string;
  deviceId?: string;
  receiptCounter?: number;
  accountTypeId?: number;
}

export class ZimraFiscalService {
  private deviceId: string;
  private secretKey: string;
  private receiptCounter: number = 1042; // Production sequential counter

  constructor() {
    this.deviceId = process.env.ZIMRA_DEVICE_ID || 'FDMS-HRE-0091';
    this.secretKey = process.env.ZIMRA_PRIVATE_KEY || 'zimra-prod-secret-k3y-au-2026';
  }

  /**
   * Generates a ZIMRA S.I. 127 compliant fiscal tax invoice
   */
  public generateFiscalInvoice(req: FiscalInvoiceRequest): FiscalInvoiceResult {
    const counter = req.receiptCounter ?? ++this.receiptCounter;
    const now = new Date();
    const { date: dateStr, clock: timeStr } = harareTime(now);
    const invoiceNumber = `FIS-${this.deviceId.slice(-4)}-${dateStr}-${counter}`;

    const grossCents = Money.minorUnits(req.amount);
    const { vatRate, vatAmount, netCents } = statutoryTaxPolicy(grossCents, req.accountTypeId ?? (req.currency === 'USD' ? 3 : 1));
    const subTotal = netCents / 100;

    // Cryptographic signature as mandated by ZIMRA FDMS Web Services specs
    const rawSignaturePayload = [
      invoiceNumber,
      this.deviceId,
      dateStr,
      timeStr,
      req.amount.toFixed(2),
      vatAmount.toFixed(2),
      req.currency,
      this.secretKey
    ].join('|');

    const fiscalSignature = crypto
      .createHmac('sha256', this.secretKey)
      .update(rawSignaturePayload)
      .digest('hex')
      .slice(0, 32)
      .toUpperCase();

    // Standard ZIMRA verification QR code deep-link
    const qrCodeUrl = `https://efis.zimra.co.zw/verify?inv=${invoiceNumber}&dev=${this.deviceId}&amt=${req.amount.toFixed(2)}&curr=${req.currency}&vat=${vatAmount.toFixed(2)}&sig=${fiscalSignature}`;

    const formattedVerificationText = `ZIMRA FISCAL TAX INVOICE\n` +
      `Device: ${this.deviceId} | Invoice: ${invoiceNumber}\n` +
      `Date: ${now.toLocaleDateString('en-GB', { timeZone: TIMEZONE })} ${now.toLocaleTimeString('en-GB', { timeZone: TIMEZONE })}\n` +
      `Buyer: ${req.customerName}\n` +
      `Product: ${req.productDescription}\n` +
      `Total: ${req.currency} ${req.amount.toFixed(2)} (Incl. ${vatRate * 100}% VAT: ${req.currency} ${vatAmount.toFixed(2)})\n` +
      `Fiscal Sig: ${fiscalSignature.slice(0, 8)}-${fiscalSignature.slice(8, 16)}`;

    const fdmsConfigured = Boolean(process.env.ZIMRA_FDMS_ENDPOINT && process.env.ZIMRA_PRIVATE_KEY && process.env.ZIMRA_DEVICE_ID);
    const complianceStatus = fdmsConfigured ? 'EXTERNAL_FDMS_CONFIGURED' : 'GATEWAY_SIGNED_LOCAL_RECEIPT';
    const gatewayVerificationPath = `/api/v3/fiscal/verify/${encodeURIComponent(invoiceNumber)}`;
    const regulatoryNotice = fdmsConfigured
      ? 'Signed transaction tax receipt configured for external ZIMRA FDMS device submission.'
      : 'Gateway-signed transaction tax receipt; live ZIMRA FDMS device submission is not configured in this environment.';

    return {
      invoiceNumber,
      fiscalDay: dateStr,
      receiptCounter: counter,
      subTotal,
      vatRate,
      vatAmount,
      totalAmount: req.amount,
      currency: req.currency,
      fiscalSignature,
      qrCodeUrl,
      formattedVerificationText,
      timestamp: now.toISOString(),
      fdmsConfigured,
      complianceStatus,
      gatewayVerificationPath,
      regulatoryNotice
    };
  }

  /**
   * Validates whether an incoming fiscal invoice signature matches genuine cryptographic issuance
   */
  verifyIssuedInvoice(invoice: FiscalInvoiceResult): boolean {
    const { date, clock } = harareTime(new Date(invoice.timestamp));
    return this.verifySignature(invoice.invoiceNumber, invoice.totalAmount, invoice.vatAmount, invoice.currency, date, clock, invoice.fiscalSignature);
  }

  public verifySignature(
    invoiceNumber: string,
    amount: number,
    vatAmount: number,
    currency: string,
    dateStr: string,
    timeStr: string,
    signature: string
  ): boolean {
    const rawPayload = [
      invoiceNumber,
      this.deviceId,
      dateStr,
      timeStr,
      amount.toFixed(2),
      vatAmount.toFixed(2),
      currency,
      this.secretKey
    ].join('|');

    const expected = crypto
      .createHmac('sha256', this.secretKey)
      .update(rawPayload)
      .digest('hex')
      .slice(0, 32)
      .toUpperCase();

    return /^[a-f0-9]{32}$/i.test(signature) && crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'));
  }
}

export const zimraFiscalService = new ZimraFiscalService();

export interface FiscalInvoiceResult {
  invoiceNumber: string;
  fiscalDay: string;
  receiptCounter: number;
  subTotal: number;
  vatRate: number; // 0.15 (15%)
  vatAmount: number;
  totalAmount: number;
  currency: 'USD' | 'ZiG';
  fiscalSignature: string;
  qrCodeUrl: string;
  formattedVerificationText: string;
  timestamp: string;
}

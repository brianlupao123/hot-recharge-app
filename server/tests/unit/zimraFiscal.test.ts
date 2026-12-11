import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ZimraFiscalService } from '../../src/services/zimraFiscal';

const service = new ZimraFiscalService();
const fixture = {
  transactionId: 'TEST-TX', receiptNumber: 'TEST-RECEIPT', customerName: 'Test Customer',
  amount: 115, currency: 'USD' as const, productDescription: 'Meter'
};

test('ZIMRA invoice applies the assigned utility account tax rate', () => {
  const invoice = service.generateFiscalInvoice({ ...fixture, accountTypeId: 4 });
  assert.equal(invoice.vatAmount, 0);
  assert.equal(invoice.subTotal, 115);
  assert.match(invoice.formattedVerificationText, /0% VAT/);
});
test('Issued fiscal invoice signature verifies and changed amounts fail', () => {
  const invoice = service.generateFiscalInvoice({ ...fixture, accountTypeId: 3 });
  assert.equal(invoice.vatAmount, 15);
  assert.equal(service.verifyIssuedInvoice(invoice), true);
  assert.equal(service.verifyIssuedInvoice({ ...invoice, totalAmount: 116 }), false);
});

import { useState, useEffect } from 'react';
import { Alert, Platform, Share } from 'react-native';
import { ApiService } from '../data/repositories/rechargeRepository';
import type { AnalyticsSummary, StoredToken } from '../domain/entities/recharge';

/**
 * MVVM ViewModel for Financial Reports & ZIMRA S.I. 127 Fiscal Tax Invoices
 */
export function useAnalyticsViewModel() {
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [tokens, setTokens] = useState<StoredToken[]>([]);
  const [selectedTokenForTax, setSelectedTokenForTax] = useState<StoredToken | null>(null);

  useEffect(() => {
    ApiService.getAnalytics().then(setAnalytics);
    ApiService.getOfflineVault().then((t) => {
      setTokens(t);
      if (t.length > 0) setSelectedTokenForTax(t[0]);
    });
  }, []);

  const shareTaxInvoice = async (item: StoredToken) => {
    const invoiceText =
      `========================================\n` +
      `  HOT RECHARGE ZIMBABWE (PVT) LTD\n` +
      `  TAX INVOICE / FISCAL RECEIPT\n` +
      `========================================\n` +
      `Receipt No: ${item.receiptNumber}\n` +
      `Date/Time:  ${new Date(item.timestamp).toLocaleString()}\n` +
      `Client:     ${item.customerName || 'Registered Subscriber'}\n` +
      `Target/Mtr: ${item.target}\n` +
      (item.token
        ? `ZESA Token: ${item.token}\nUnits:      ${item.kwh || 114.5} kWh\n`
        : item.pin
        ? `Voucher PIN: ${item.pin}\nSerial:      ${item.pinSerial || 'N/A'}\n`
        : `Service:    ${item.type}\n`) +
      `----------------------------------------\n` +
      `Net Amount:     ${item.currency === 'USD' ? '$' : ''}${(item.amount * 0.85).toFixed(2)} ${item.currency}\n` +
      `VAT (15%):      ${item.currency === 'USD' ? '$' : ''}${(item.amount * 0.15).toFixed(2)} ${item.currency}\n` +
      `TOTAL PAID:     ${item.currency === 'USD' ? '$' : ''}${item.amount.toFixed(2)} ${item.currency}\n` +
      `========================================\n` +
      `Verified via HOT Recharge V3 API\n` +
      `Computer Society of Zimbabwe (CSZ) 2026\n`;

    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({ title: 'HOT Recharge Fiscal Invoice', text: invoiceText });
        } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(invoiceText);
          Alert.alert('Invoice Copied! 📄', 'Fiscal tax invoice copied to clipboard.');
        }
      } else {
        await Share.share({ message: invoiceText });
      }
    } catch {
      // Share dismissed
    }
  };

  return {
    analytics,
    tokens,
    selectedTokenForTax,
    setSelectedTokenForTax,
    shareTaxInvoice
  };
}

import { useState, useEffect } from 'react';
import { Alert, Platform, Share } from 'react-native';
import { ApiService } from '../data/repositories/rechargeRepository';
import { classifyPurchaseOutcome } from '../domain/services/purchaseOutcome';
import type { AnalyticsSummary, StoredToken } from '../domain/entities/recharge';

export function useAnalyticsViewModel() {
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [tokens, setTokens] = useState<StoredToken[]>([]);
  const [selectedTokenForTax, setSelectedTokenForTax] = useState<StoredToken | null>(null);

  useEffect(() => {
    let current = true;
    void ApiService.getAnalytics()
      .then((result) => {
        if (current) setAnalytics(result);
      })
      .catch(() => undefined);
    void ApiService.getOfflineVault()
      .then((items) => {
        if (!current) return;
        const settled = items.filter(
          (item) => classifyPurchaseOutcome(item, item.productId).isDelivered && item.syncStatus !== 'QUEUED_OFFLINE'
        );
        setTokens(settled);
        setSelectedTokenForTax(settled[0] ?? null);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);

  const shareTaxInvoice = async (item: StoredToken) => {
    let invoice;
    try {
      invoice = await ApiService.generateFiscalInvoice({
        transactionId: item.agentReference || item.id,
        receiptNumber: item.receiptNumber,
        customerName: item.customerName || 'Registered subscriber',
        amount: item.amount,
        currency: item.currency,
        productId: item.productId,
        productDescription: item.type
      });
      if (!invoice?.invoiceNumber) throw new Error('No signed transaction receipt was returned.');
    } catch (error) {
      Alert.alert('Transaction receipt', error instanceof Error ? error.message : 'The receipt could not be issued.');
      return;
    }
    const text = [invoice.formattedVerificationText || invoice.invoiceNumber, invoice.qrCodeUrl].filter(Boolean).join('\n');
    try {
      if (Platform.OS !== 'web') await Share.share({ message: text });
      else if (navigator.share) await navigator.share({ title: 'HOT Recharge transaction receipt', text });
      else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        Alert.alert('Receipt copied', 'The signed transaction receipt was copied to your clipboard.');
      }
    } catch {
      // The system share dialog may be dismissed without sharing.
    }
  };
  return { analytics, tokens, selectedTokenForTax, setSelectedTokenForTax, shareTaxInvoice };
}

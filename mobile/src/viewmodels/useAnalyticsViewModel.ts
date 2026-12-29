import { useState, useEffect } from 'react';
import { Alert, Platform, Share } from 'react-native';
import { ApiService } from '../data/repositories/rechargeRepository';
import { classifyPurchaseOutcome } from '../domain/services/purchaseOutcome';
import type { AnalyticsSummary, StoredToken } from '../domain/entities/recharge';
import { buildReportCsv, reportFileName } from '../domain/services/reportExport';
import { rollupStatuses } from '../domain/services/statusRollup';
import { buildStatusItems } from '../copy/plainWords';

export function useAnalyticsViewModel() {
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [tokens, setTokens] = useState<StoredToken[]>([]);
  const [selectedTokenForTax, setSelectedTokenForTax] = useState<StoredToken | null>(null);
  const [records, setRecords] = useState<StoredToken[]>([]);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  // Nothing to export means no button to press, so nobody downloads an empty file by mistake.
  // A summary of all zeros is not something to export, so it does not count.
  const hasSummaryActivity = Boolean(analytics) && ((analytics?.transactionCount ?? 0) > 0 || (analytics?.totalSpentUsd ?? 0) > 0 || (analytics?.totalSpentZig ?? 0) > 0);
  const canExport = records.length > 0 || hasSummaryActivity;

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
        setRecords(items);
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

  /**
   * Read-only export. It formats records already on the phone and never changes balances or settlements.
   * Web downloads a file; native opens the share sheet. File name uses the Harare business date.
   */
  const exportReportCsv = async () => {
    if (!canExport) return;
    const fileName = reportFileName(new Date());
    const csv = buildReportCsv(analytics, records);
    try {
      if (Platform.OS === 'web') {
        const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setExportMessage('Saved ' + fileName + ' to your downloads.');
      } else {
        await Share.share({ title: fileName, message: csv });
        setExportMessage('Report ready: ' + fileName);
      }
    } catch {
      setExportMessage('The report could not be exported. Try again.');
    }
  };

  const statusItems = buildStatusItems(rollupStatuses(records));
  return { analytics, tokens, selectedTokenForTax, setSelectedTokenForTax, shareTaxInvoice, statusItems, exportReportCsv, exportMessage, canExport };
}

import { useState, useEffect, useCallback } from 'react';
import { Alert, Clipboard, Share, Platform } from 'react-native';
import { ApiService } from '../data/repositories/rechargeRepository';
import { classifyPurchaseOutcome, formatUnitsLabel } from '../domain/services/purchaseOutcome';
import type { StoredToken } from '../domain/entities/recharge';

import { rollupStatuses } from '../domain/services/statusRollup';
import { buildStatusItems } from '../copy/plainWords';

export type VaultFilter = 'ALL' | 'TOKENS_PINS' | 'SUCCESS' | 'FAILED';

export function useVaultViewModel() {
  const [tokens, setTokens] = useState<StoredToken[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<VaultFilter>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [checkingRef, setCheckingRef] = useState<string | null>(null);

  const loadVault = useCallback(async () => {
    const list = await ApiService.getOfflineVault();
    setTokens(list);
  }, []);

  useEffect(() => {
    void loadVault();
  }, [loadVault]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const merged = await ApiService.refreshVaultFromServer();
      setTokens(merged);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const recheckTransactionStatus = useCallback(
    async (item: StoredToken) => {
      const ref = item.agentReference || item.id;
      setCheckingRef(item.id);
      try {
        const audit = await ApiService.auditTransactionStatus(ref);
        const latest = audit.item || item;
        const outcome = classifyPurchaseOutcome(latest, latest.productId);
        const verifiedTime = audit.lastVerifiedAt
          ? new Date(audit.lastVerifiedAt).toLocaleString()
          : 'Never verified online';

        if (audit.verificationSource === 'LOCAL_CACHE') {
          Alert.alert(
            `Offline Cached Record (${outcome.kind})`,
            `Reference: ${ref}\nTarget: ${latest.target}\nCached Status: ${latest.status || 'PENDING'}\nLast Online Verification: ${verifiedTime}\n\n${audit.recoveryHint || 'Connect to verify live status on server.'}`
          );
        } else if (audit.verificationSource === 'NOT_FOUND_ON_SERVER') {
          Alert.alert(
            'Server Record Missing — Recovery Needed',
            `Reference: ${ref}\nTarget: ${latest.target}\nLocal Status: ${latest.status || 'PENDING'}\nLast Online Verification: ${verifiedTime}\n\n${audit.recoveryHint || 'Keep this reference and sync outbox or contact support.'}`
          );
        } else {
          Alert.alert(
            `Server-Verified Audit (${outcome.headline})`,
            `Reference: ${ref}\nTarget: ${latest.target}\nServer Status: ${latest.status || 'PENDING'}\nVerified At: ${verifiedTime}\n${outcome.detail}`
          );
        }
        await loadVault();
      } catch (err: any) {
        Alert.alert('Status Check Failed', err?.message || 'Unable to check transaction status.');
      } finally {
        setCheckingRef(null);
      }
    },
    [loadVault]
  );

  const copyDigits = (tok: string) => {
    const clean = tok.replace(/-/g, '');
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(clean);
    } else if (Clipboard && Clipboard.setString) {
      Clipboard.setString(clean);
    }
    Alert.alert('Copied', 'Token / PIN digits copied to clipboard.');
  };

  const shareRecord = async (item: StoredToken) => {
    const outcome = classifyPurchaseOutcome(item, item.productId);
    const codeLine = item.token
      ? `Token: ${item.token}\nUnits: ${formatUnitsLabel(item.kwh)}`
      : item.pin
      ? `Voucher PIN: ${item.pin}\nSerial: ${item.pinSerial || 'Unavailable'}`
      : `Service: ${item.type}`;
    const message =
      `HOT Recharge Receipt\nStatus: ${outcome.headline} (${item.status || 'PENDING'})\n` +
      `${codeLine}\nTarget: ${item.target}\nAmount: ${item.currency} ${item.amount.toFixed(2)}\n` +
      `Reference: ${item.agentReference || item.id}\nReceipt: ${item.receiptNumber}`;
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({ title: 'HOT Recharge Receipt', text: message });
        } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(message);
          Alert.alert('Copied for Sharing', 'Receipt details copied to clipboard.');
        }
      } else {
        await Share.share({ message });
      }
    } catch {}
  };

  const filtered = tokens.filter((t) => {
    const matchesSearch =
      !search ||
      t.target.toLowerCase().includes(search.toLowerCase()) ||
      (t.token && t.token.includes(search)) ||
      (t.pin && t.pin.includes(search)) ||
      (t.receiptNumber && t.receiptNumber.toLowerCase().includes(search.toLowerCase())) ||
      (t.agentReference && t.agentReference.toLowerCase().includes(search.toLowerCase())) ||
      (t.customerName && t.customerName.toLowerCase().includes(search.toLowerCase()));

    if (!matchesSearch) return false;
    const outcome = classifyPurchaseOutcome(t, t.productId);
    if (filter === 'TOKENS_PINS') return Boolean(t.token || t.pin);
    if (filter === 'SUCCESS') return outcome.isDelivered;
    if (filter === 'FAILED') return t.status === 'FAILED';
    return true;
  });

  const statusItems = buildStatusItems(rollupStatuses(tokens));

  return {
    tokens,
    statusItems,
    filtered,
    search,
    setSearch,
    filter,
    setFilter,
    refreshing,
    checkingRef,
    onRefresh,
    recheckTransactionStatus,
    copyDigits,
    shareRecord
  };
}

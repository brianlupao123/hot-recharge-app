import { useState, useEffect, useCallback } from 'react';
import { Alert, Clipboard, Share, Platform } from 'react-native';
import { ApiService } from '../data/repositories/rechargeRepository';
import type { StoredToken } from '../domain/entities/recharge';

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
    loadVault();
  }, [loadVault]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadVault();
    setRefreshing(false);
  }, [loadVault]);

  const recheckTransactionStatus = useCallback(
    async (item: StoredToken) => {
      const ref = item.agentReference || item.id;
      setCheckingRef(item.id);
      try {
        const liveStatus = await ApiService.checkTransactionStatus(ref);
        if (liveStatus) {
          Alert.alert(
            `Transaction Audit (${liveStatus.status || item.status || 'SUCCESS'})`,
            `Reference: ${ref}\nTarget: ${item.target}\nStatus: ${liveStatus.status || item.status || 'SUCCESS'}\n${liveStatus.message || item.message || 'Verified on HOT Recharge V3 ledger.'}`
          );
          await loadVault();
        }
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
    Alert.alert('Copied! 📋', 'Token / PIN digits copied to clipboard.');
  };

  const shareRecord = async (item: StoredToken) => {
    const codeLine = item.token
      ? `Token: ${item.token}\nUnits: ${item.kwh || 0} kWh`
      : item.pin
      ? `Voucher PIN: ${item.pin}\nSerial: ${item.pinSerial || 'N/A'}`
      : `Service: ${item.type}`;
    const message = `HOT Recharge Receipt\nStatus: ${item.status || 'SUCCESS'}\n${codeLine}\nTarget: ${item.target}\nAmount: ${item.currency} ${item.amount}\nReceipt: ${item.receiptNumber}`;
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({ title: 'HOT Recharge Receipt', text: message });
        } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(message);
          Alert.alert('Copied for Sharing! 📲', 'Receipt details copied to clipboard.');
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
      (t.customerName && t.customerName.toLowerCase().includes(search.toLowerCase()));

    if (!matchesSearch) return false;
    if (filter === 'TOKENS_PINS') return Boolean(t.token || t.pin);
    if (filter === 'SUCCESS') return (t.status || 'SUCCESS') === 'SUCCESS';
    if (filter === 'FAILED') return t.status === 'FAILED';
    return true;
  });

  return {
    tokens,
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

import { useMemo } from 'react';
import type { HotPalette } from '../theme/sunlightVendorTheme';
import { useHotTheme } from '../context/ThemeContext';
import { HelperBanner } from '../components/ui/HelperBanner';
import React from 'react';
import { View, Text, StyleSheet, FlatList, Platform } from 'react-native';
import { Container, Card, Input, Tabs, PageHeader, Icon, StatusSummary } from '../components/ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tokens } from '../theme/tokens';
import { VaultTokenCard } from '../components/vault/VaultTokenCard';
import { useVaultViewModel } from '../viewmodels/useVaultViewModel';

export default function VaultScreen() {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const vm = useVaultViewModel();
  const { bottom } = useSafeAreaInsets();

  return (
    <FlatList
      data={vm.filtered}
      keyExtractor={item => item.id}
      initialNumToRender={8}
      maxToRenderPerBatch={8}
      windowSize={5}
      removeClippedSubviews={Platform.OS === 'android'}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      contentContainerStyle={{ paddingBottom: Math.max(bottom, 24) }}
      refreshing={vm.refreshing}
      onRefresh={vm.onRefresh}
      ListHeaderComponent={
        <Container maxWidth={920} paintBackground style={{ paddingTop: Tokens.spacing.lg }}>
        <PageHeader
          title="Transactions, Tokens & PINs Vault"
          subtitle="Find past purchases, electricity tokens and airtime PINs."
          badges={[
            { label: 'TOKENS & PINS ARCHIVE', variant: 'warning' },
            { label: 'SUCCESS & FAILURE AUDIT', variant: 'success' }
          ]}
        />

        <View style={{ marginBottom: Tokens.spacing.md }}>
          <Tabs
            tabs={[
              { id: 'ALL', label: 'All' },
              { id: 'TOKENS_PINS', label: 'Tokens & PINs' },
              { id: 'SUCCESS', label: 'Success' },
              { id: 'FAILED', label: 'Failed' }
            ]}
            activeTab={vm.filter}
            onTabChange={(k) => vm.setFilter(k as any)}
          />
        </View>

        <View style={{ marginBottom: Tokens.spacing.xs }}>
          <Input
            placeholder="Search by phone, meter, 20-digit token, PIN, or receipt..."
            value={vm.search}
            onChangeText={vm.setSearch}
          />
        </View>

        {vm.statusItems.length > 0 ? <StatusSummary items={vm.statusItems} /> : null}

        <HelperBanner>Tokens and PINs stay available offline. Use Check Status on a pending or failed transaction to refresh its result.</HelperBanner>
        <View style={styles.countRow}>
          <Text style={styles.countText}>
            Showing {vm.filtered.length} {vm.filtered.length === 1 ? 'transaction' : 'transactions'}
          </Text>
        </View>

        </Container>
      }
      ListEmptyComponent={
        <Container maxWidth={920}>
          <Card style={styles.emptyCard}>
            <Card.Content>
              <View style={{ alignItems: 'center', marginBottom: 8 }}><Icon name="folder" size={36} color={palette.textSecondary} /></View>
              <Text style={styles.emptyTitle}>No matching transactions found</Text>
              <Text style={styles.emptySub}>
                Completed or failed recharges across ZESA, Airtime, PIN Vouchers, TelOne, and Nyaradzo appear here automatically.
              </Text>
            </Card.Content>
          </Card>
        </Container>
      }
      renderItem={({ item }) => (
        <Container maxWidth={920}>
          <VaultTokenCard
            item={item}
            onCopyToken={vm.copyDigits}
            onShareToken={vm.shareRecord}
            onRecheckStatus={vm.recheckTransactionStatus}
            checking={vm.checkingRef === item.id}
          />
        </Container>
      )}
    />
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  countRow: {
    marginBottom: Tokens.spacing.sm
  },
  countText: {
    fontSize: 14,
    color: palette.textMuted,
    fontWeight: '600'
  },
  emptyCard: {
    padding: Tokens.spacing.xl,
    alignItems: 'center'
  },
  emptyIcon: {
    fontSize: 36,
    textAlign: 'center',
    marginBottom: 8
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: palette.textPrimary,
    textAlign: 'center'
  },
  emptySub: {
    fontSize: 14,
    color: palette.textSecondary,
    textAlign: 'center',
    marginTop: 4
  }
});

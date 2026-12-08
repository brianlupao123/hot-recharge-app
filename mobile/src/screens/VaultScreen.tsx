import React from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Container, Card, Input, Tabs, PageHeader } from '../components/ui';
import { Tokens } from '../theme/tokens';
import { VaultTokenCard } from '../components/vault/VaultTokenCard';
import { useVaultViewModel } from '../viewmodels/useVaultViewModel';

export default function VaultScreen() {
  const vm = useVaultViewModel();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: Tokens.colors.background }}
      refreshControl={<RefreshControl refreshing={vm.refreshing} onRefresh={vm.onRefresh} tintColor={Tokens.colors.hotGold} />}
    >
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader
          title="Transactions, Tokens & PINs Vault"
          subtitle="Audit last transactions (Success & Failure) via /query/transaction/{AgentReference} and access stored 20-digit ZESA tokens and 16-digit PIN vouchers offline."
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

        <View style={styles.countRow}>
          <Text style={styles.countText}>
            Showing {vm.filtered.length} {vm.filtered.length === 1 ? 'transaction' : 'transactions'}
          </Text>
        </View>

        {vm.filtered.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Card.Content>
              <Text style={styles.emptyIcon}>📂</Text>
              <Text style={styles.emptyTitle}>No matching transactions found</Text>
              <Text style={styles.emptySub}>
                Completed or failed recharges across ZESA, Airtime, PIN Vouchers, TelOne, and Nyaradzo appear here automatically.
              </Text>
            </Card.Content>
          </Card>
        ) : (
          vm.filtered.map((item) => (
            <VaultTokenCard
              key={item.id}
              item={item}
              onCopyToken={vm.copyDigits}
              onShareToken={vm.shareRecord}
              onRecheckStatus={vm.recheckTransactionStatus}
              checking={vm.checkingRef === item.id}
            />
          ))
        )}

        <View style={{ height: 48 }} />
      </Container>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  countRow: {
    marginBottom: Tokens.spacing.sm
  },
  countText: {
    fontSize: 12,
    color: Tokens.colors.textMuted,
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
    color: Tokens.colors.textPrimary,
    textAlign: 'center'
  },
  emptySub: {
    fontSize: 13,
    color: Tokens.colors.textSecondary,
    textAlign: 'center',
    marginTop: 4
  }
});

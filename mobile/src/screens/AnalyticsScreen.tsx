import { useHotTheme } from '../context/ThemeContext';
import React from 'react';
import { View, Text } from 'react-native';
import { Container, PageHeader, KpiCard, KeyboardSafeScroll } from '../components/ui';
import { Tokens } from '../theme/tokens';
import { useAnalyticsViewModel } from '../viewmodels/useAnalyticsViewModel';

import { CategoryBreakdownCard } from '../components/analytics/CategoryBreakdownCard';
import { FiscalInvoiceCard } from '../components/analytics/FiscalInvoiceCard';

export default function AnalyticsScreen() {
  const { colors: palette } = useHotTheme();
  const vm = useAnalyticsViewModel();

  return (
    <KeyboardSafeScroll>
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader
          title="Financial Reports & Transaction Receipts"
          subtitle="Settled spending summary, category breakdown, and locally signed transaction tax receipts."
          badges={[
            { label: 'AUDIT LEDGER', variant: 'brand' },
            { label: 'SIGNED TRANSACTION RECEIPTS', variant: 'info' }
          ]}
        />

        {vm.analytics?.isPartialOffline && (
          <View
            style={{
              padding: 12,
              borderRadius: 10,
              marginBottom: Tokens.spacing.md,
              backgroundColor: 'rgba(245, 166, 35, 0.12)',
              borderWidth: 1,
              borderColor: 'rgba(245, 166, 35, 0.35)'
            }}
          >
            <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
              Partial Offline Report — showing cached device records only. Connect online for authoritative server totals.
            </Text>
          </View>
        )}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Tokens.spacing.md, marginBottom: Tokens.spacing.lg }}>
          <KpiCard
            label="Settled spending (USD)"
            value={vm.analytics ? 'USD ' + vm.analytics.totalSpentUsd.toFixed(2) : '—'}
            subtitle={vm.analytics?.isPartialOffline ? 'Partial offline cache' : 'Server & Vault records'}
          />
          <KpiCard
            label="Settled spending (ZiG)"
            value={vm.analytics ? vm.analytics.totalSpentZig.toFixed(2) + ' ZiG' : '—'}
            subtitle={vm.analytics?.isPartialOffline ? 'Partial offline cache' : 'Server & Vault records'}
          />
          <KpiCard
            label="Lifeline Subsidies Saved"
            value={vm.analytics ? 'USD ' + vm.analytics.monthlySavingsLifeline.toFixed(2) : '—'}
            subtitle="Tier 1 Subsidized Tariff Estimate"
            valueColor={palette.zesaGreen}
            borderColor="rgba(16, 185, 129, 0.4)"
          />
        </View>

        <CategoryBreakdownCard analytics={vm.analytics} />

        <FiscalInvoiceCard
          tokens={vm.tokens}
          selectedToken={vm.selectedTokenForTax}
          onSelectToken={vm.setSelectedTokenForTax}
          onShareInvoice={vm.shareTaxInvoice}
        />
      </Container>
    </KeyboardSafeScroll>
  );
}

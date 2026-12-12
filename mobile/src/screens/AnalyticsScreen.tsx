import { useHotTheme } from '../context/ThemeContext';
import React from 'react';
import { View } from 'react-native';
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
          title="Financial Reports & Fiscal Invoices"
          subtitle="Executive spending audit, multi-entity category ledgers, and official ZIMRA-compliant tax receipts."
          badges={[
            { label: 'ORAC AUDIT LEDGER', variant: 'brand' },
            { label: 'ZIMRA FISCAL TAX COMPLIANT', variant: 'success' }
          ]}
        />

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Tokens.spacing.md, marginBottom: Tokens.spacing.lg }}>
          <KpiCard
            label="Settled spending (USD)"
            value={vm.analytics ? 'USD ' + vm.analytics.totalSpentUsd.toFixed(2) : '—'}
            subtitle="Vault and gateway records"
          />
          <KpiCard label="Settled spending (ZiG)" value={vm.analytics ? vm.analytics.totalSpentZig.toFixed(2) + " ZiG" : "—"} />
          <KpiCard
            label="Lifeline Subsidies Saved"
            value={vm.analytics ? 'USD ' + vm.analytics.monthlySavingsLifeline.toFixed(2) : '—'}
            subtitle="Tier 1 Subsidized Tariff Efficiency"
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

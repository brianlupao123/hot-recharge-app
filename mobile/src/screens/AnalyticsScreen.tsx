import React from 'react';
import { View } from 'react-native';
import { Container, PageHeader, KpiCard, KeyboardSafeScroll } from '../components/ui';
import { Tokens } from '../theme/tokens';
import { useAnalyticsViewModel } from '../viewmodels/useAnalyticsViewModel';

import { CategoryBreakdownCard } from '../components/analytics/CategoryBreakdownCard';
import { FiscalInvoiceCard } from '../components/analytics/FiscalInvoiceCard';

export default function AnalyticsScreen() {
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
            label="Total Utilities Spent (USD)"
            value={`$${vm.analytics?.totalSpentUsd?.toFixed(2) || '75.00'}`}
            subtitle="Current Billing Cycle"
          />
          <KpiCard
            label="Lifeline Subsidies Saved"
            value={`+$${vm.analytics?.monthlySavingsLifeline?.toFixed(2) || '18.50'}`}
            subtitle="Tier 1 Subsidized Tariff Efficiency"
            valueColor={Tokens.colors.zesaGreen}
            borderColor="rgba(16, 185, 129, 0.4)"
          />
        </View>

        <CategoryBreakdownCard zesaTotalUsd={vm.analytics?.zesaTotalUsd || 70.0} />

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

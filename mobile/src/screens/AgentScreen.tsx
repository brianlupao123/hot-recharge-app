import { useHotTheme } from '../context/ThemeContext';
import React from 'react';
import { View, Text } from 'react-native';
import {
  Container,
  Card,
  Button,
  Input,
  Badge,
  PageHeader,
  KpiCard,
  DataRow,
  KeyboardSafeScroll
} from '../components/ui';
import { PreDebitConfirmModal } from '../components/PreDebitConfirmModal';
import { Tokens } from '../theme/tokens';
import { useAgentViewModel } from '../viewmodels/useAgentViewModel';

export default function AgentScreen() {
  const { colors: palette } = useHotTheme();
  const vm = useAgentViewModel();

  const floatDisplay = vm.loadingMetrics
    ? 'Loading…'
    : !vm.metrics?.available || typeof vm.metrics.floatBalanceUsd !== 'number'
    ? 'Unavailable'
    : `$${vm.metrics.floatBalanceUsd.toFixed(2)}`;

  const tillDisplay = vm.loadingMetrics
    ? 'Loading till…'
    : vm.metrics?.tillNumber
    ? `Till ID: ${vm.metrics.tillNumber}`
    : 'Till ID: Unavailable';

  const commissionDisplay = vm.loadingMetrics
    ? 'Loading…'
    : !vm.metrics?.available || typeof vm.metrics.commissionsEarnedUsd !== 'number'
    ? 'Unavailable'
    : `+$${vm.metrics.commissionsEarnedUsd.toFixed(2)}`;

  const salesCountDisplay = vm.loadingMetrics
    ? "Today's Settled Sales: Loading…"
    : !vm.metrics?.available || typeof vm.metrics.todaySalesCount !== 'number'
    ? "Today's Settled Sales: Unavailable"
    : `Today's Settled Sales: ${vm.metrics.todaySalesCount}` +
      (vm.metrics.pendingCount ? ` (${vm.metrics.pendingCount} pending)` : '');

  return (
    <KeyboardSafeScroll>
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader
          title="Merchant & Reseller Agent Console"
          subtitle="Point-of-Sale voucher dispensation with settlement-verified commissions and real-time float accounting."
          badges={[
            { label: 'COMMERCIAL TILL', variant: 'brand' },
            { label: 'SETTLEMENT-VERIFIED COMMISSIONS', variant: 'success' }
          ]}
        />

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Tokens.spacing.md, marginBottom: Tokens.spacing.lg }}>
          <KpiCard
            label="Till Float Balance (USD)"
            value={floatDisplay}
            subtitle={tillDisplay}
            borderColor="rgba(245, 166, 35, 0.4)"
          />
          <KpiCard
            label="Settled Commissions Earned (USD)"
            value={commissionDisplay}
            subtitle={salesCountDisplay}
            valueColor={palette.zesaGreen}
            borderColor="rgba(16, 185, 129, 0.4)"
          />
        </View>

        <Card style={{ marginBottom: Tokens.spacing.lg }}>
          <Card.Header>
            <Card.Title>Settled Commission Schedule</Card.Title>
            <Card.Description>Commissions accrue only after upstream delivery &amp; settlement confirmation</Card.Description>
          </Card.Header>
          <Card.Content>
            <DataRow
              label="Mobile Airtime (Econet / NetOne / Telecel)"
              value={<Badge variant="success" label="2.5% ON SETTLEMENT" size="sm" />}
            />
            <DataRow
              label="ZETDC Prepaid Electricity (ZESA)"
              value={<Badge variant="warning" label="1.5% ON SETTLEMENT" size="sm" />}
            />
            <DataRow
              label="TelOne & Broadband Vouchers"
              value={<Badge variant="info" label="2.0% ON SETTLEMENT" size="sm" />}
            />
          </Card.Content>
        </Card>

        <Card style={{ marginBottom: Tokens.spacing.lg }}>
          <Card.Header>
            <Card.Title>Walk-in POS Dispenser</Card.Title>
            <Card.Description>Issue Product #100 pinless airtime directly from merchant float</Card.Description>
          </Card.Header>
          <Card.Content>
            <Input
              label="Customer Phone Number"
              required
              placeholder="Enter walk-in customer mobile number"
              value={vm.sellTarget}
              error={vm.debit.problems.target}
              onChangeText={vm.setSellTarget}
              keyboardType="phone-pad"
            />

            <Input
              label="Dispensation Amount (USD)"
              required
              placeholder="Enter USD amount"
              value={vm.sellAmount}
              error={vm.debit.problems.amount}
              onChangeText={vm.setSellAmount}
              keyboardType="decimal-pad"
            />

            <Button
              variant="primary"
              size="lg"
              loading={vm.dispensing}
              disabled={vm.dispensing || !vm.sellTarget.trim() || !vm.sellAmount.trim()}
              onPress={vm.handleAgentSell}
            >
              Review POS Sale (Est. Settled Commission +${vm.projectedSettledCommission} USD)
            </Button>

            {vm.lastOutcome && (
              <View style={{ marginTop: Tokens.spacing.md }}>
                <Text style={{ color: palette.textPrimary, fontWeight: '800', fontSize: 13 }}>
                  {vm.lastOutcome.headline} (Ref: {vm.lastOutcome.reference})
                </Text>
                <Text style={{ color: palette.textSecondary, fontSize: 12, marginTop: 4 }}>
                  {vm.lastOutcome.detail}
                </Text>
                {vm.lastOutcome.storageWarning && (
                  <Text style={{ color: palette.hotGold, fontSize: 12, marginTop: 4 }}>
                    {vm.lastOutcome.storageWarning}
                  </Text>
                )}
              </View>
            )}
          </Card.Content>
        </Card>

        <PreDebitConfirmModal
          review={vm.debit.review}
          onCancel={vm.debit.cancel}
          onConfirm={vm.debit.confirm}
        />
      </Container>
    </KeyboardSafeScroll>
  );
}

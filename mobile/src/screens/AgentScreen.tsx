import { useHotTheme } from '../context/ThemeContext';
import React from 'react';
import { View } from 'react-native';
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
import { Tokens } from '../theme/tokens';
import { useAgentViewModel } from '../viewmodels/useAgentViewModel';

export default function AgentScreen() {
  const { colors: palette } = useHotTheme();
  const vm = useAgentViewModel();

  return (
    <KeyboardSafeScroll>
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader
          title="Merchant & Reseller Agent Console"
          subtitle="Point-of-Sale over-the-counter voucher dispensation with automated commissions and real-time float reconciliation."
          badges={[
            { label: 'COMMERCIAL TILL', variant: 'brand' },
            { label: 'AGENT COMMISSION ENGINE', variant: 'success' }
          ]}
        />

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Tokens.spacing.md, marginBottom: Tokens.spacing.lg }}>
          <KpiCard
            label="Till Float Balance (USD)"
            value={`$${vm.metrics?.floatBalanceUsd.toFixed(2) || '540.25'}`}
            subtitle={`Till ID: ${vm.metrics?.tillNumber || 'HOT-TILL-8842'}`}
            borderColor="rgba(245, 166, 35, 0.4)"
          />
          <KpiCard
            label="Commissions Earned (USD)"
            value={`+$${vm.metrics?.commissionsEarnedUsd.toFixed(2) || '48.60'}`}
            subtitle={`Today's Transactions: ${vm.metrics?.todaySalesCount || 19}`}
            valueColor={palette.zesaGreen}
            borderColor="rgba(16, 185, 129, 0.4)"
          />
        </View>

        <Card style={{ marginBottom: Tokens.spacing.lg }}>
          <Card.Header>
            <Card.Title>Official Agent Commission Structure</Card.Title>
            <Card.Description>Instant automatic credit into your merchant settlement wallet</Card.Description>
          </Card.Header>
          <Card.Content>
            <DataRow
              label="📱 Mobile Airtime (Econet / NetOne / Telecel)"
              value={<Badge variant="success" label="2.5% CREDIT" size="sm" />}
            />
            <DataRow
              label="⚡ ZETDC Prepaid Electricity (ZESA)"
              value={<Badge variant="warning" label="1.5% CREDIT" size="sm" />}
            />
            <DataRow
              label="🌐 TelOne & Broadband Vouchers"
              value={<Badge variant="info" label="2.0% CREDIT" size="sm" />}
            />
          </Card.Content>
        </Card>

        <Card style={{ marginBottom: Tokens.spacing.lg }}>
          <Card.Header>
            <Card.Title>Rapid Walk-in POS Dispenser</Card.Title>
            <Card.Description>Issue Product #100 pinless airtime directly from merchant float</Card.Description>
          </Card.Header>
          <Card.Content>
            <Input
              label="Customer Phone Number"
              placeholder="e.g. 0771234567"
              value={vm.sellTarget}
              onChangeText={vm.setSellTarget}
              keyboardType="phone-pad"
            />

            <Input
              label="Dispensation Amount (USD)"
              placeholder="e.g. 5"
              value={vm.sellAmount}
              onChangeText={vm.setSellAmount}
              keyboardType="decimal-pad"
            />

            <Button
              variant="primary"
              size="lg"
              loading={vm.dispensing}
              onPress={vm.handleAgentSell}
            >
              Sell Voucher & Earn Commission (+${vm.estimatedCommission} USD)
            </Button>
          </Card.Content>
        </Card>
      </Container>
    </KeyboardSafeScroll>
  );
}

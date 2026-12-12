import { useMemo } from 'react';
import type { HotPalette } from '../theme/sunlightVendorTheme';
import { useHotTheme } from '../context/ThemeContext';
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import {
  Container,
  Card,
  Button,
  Badge,
  PageHeader,
  KeyboardSafeScroll
} from '../components/ui';
import { Tokens } from '../theme/tokens';
import { MeterFleetItem } from '../components/fleet/MeterFleetItem';
import { useMeterFleetViewModel } from '../viewmodels/useMeterFleetViewModel';

export default function MeterFleetScreen() {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const vm = useMeterFleetViewModel();

  return (
    <KeyboardSafeScroll>
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader
          title="Multi-Property Meter Fleet"
          subtitle="Enterprise property management console for landlords, estates, and organizations managing distributed ZETDC meters with consolidated 1-tap checkout."
          badges={[
            { label: 'ORAC MULTI-ENTITY FLEET', variant: 'brand' },
            { label: 'CONSOLIDATED SETTLEMENT', variant: 'warning' }
          ]}
        />

        <Card style={styles.summaryCard}>
          <Card.Content>
            <View style={styles.summaryRow}>
              <View>
                <Text style={styles.summaryLabel}>Total Properties Managed</Text>
                <Text style={styles.summaryCount}>{vm.meters.length} Active Meters</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.summaryLabel}>Batch Cart Total</Text>
                <Text style={styles.summaryTotal}>${vm.calculateTotal().toFixed(2)} USD</Text>
              </View>
            </View>
          </Card.Content>
        </Card>

        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Select Meters for Consolidated Checkout</Text>
          <TouchableOpacity onPress={vm.toggleAll}>
            <Text style={styles.toggleAllText}>Toggle All</Text>
          </TouchableOpacity>
        </View>

        {vm.meters.map((m) => (
          <MeterFleetItem
            key={m.id}
            meter={m}
            isSelected={!!vm.selectedMeters[m.id]}
            amount={vm.amounts[m.id] || '20'}
            onToggleSelect={() => vm.toggleSelect(m.id)}
            onAmountChange={(v) => vm.setMeterAmount(m.id, v)}
          />
        ))}

        <Button
          variant="primary"
          size="lg"
          loading={vm.loading}
          disabled={vm.loading || vm.calculateTotal() <= 0}
          onPress={vm.handleBatchRecharge}
          style={styles.batchBtn}
        >
          Consolidated 1-Tap Checkout (${vm.calculateTotal().toFixed(2)} USD)
        </Button>

        {vm.batchResults.length > 0 && (
          <Card style={styles.batchResultCard}>
            <Card.Header>
              <Card.Title>⚡ Generated Batch Tokens</Card.Title>
              <Card.Description>Dispensed and committed to your Encrypted Offline Vault</Card.Description>
            </Card.Header>
            <Card.Content>
              {vm.batchResults.map((r, i) => (
                <View key={i} style={styles.tokenLine}>
                  <View style={styles.tokenLineTop}>
                    <Text style={styles.tokenLineMeter}>Meter: {r.target}</Text>
                    <Badge variant="success" label={`${r.kwh || 114.5} kWh`} size="sm" />
                  </View>
                  <Text style={styles.tokenLineCode}>{r.token}</Text>
                  <Text style={styles.tokenLineReceipt}>Receipt: {r.receiptNumber}</Text>
                </View>
              ))}
            </Card.Content>
          </Card>
        )}
      </Container>
    </KeyboardSafeScroll>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  summaryCard: {
    marginBottom: Tokens.spacing.lg,
    borderColor: 'rgba(245, 166, 35, 0.4)'
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  summaryLabel: {
    fontSize: 11,
    color: palette.textSecondary
  },
  summaryCount: {
    fontSize: 18,
    fontWeight: '800',
    color: palette.textPrimary,
    marginTop: 2
  },
  summaryTotal: {
    fontSize: 24,
    fontWeight: '900',
    color: palette.hotGold,
    marginTop: 2
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Tokens.spacing.sm
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.textPrimary
  },
  toggleAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.hotGold
  },
  batchBtn: {
    marginTop: Tokens.spacing.md
  },
  batchResultCard: {
    marginTop: Tokens.spacing.lg,
    borderColor: 'rgba(16, 185, 129, 0.4)'
  },
  tokenLine: {
    backgroundColor: '#0A0C10',
    padding: Tokens.spacing.md,
    borderRadius: Tokens.radii.md,
    marginBottom: Tokens.spacing.xs,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)'
  },
  tokenLineTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4
  },
  tokenLineMeter: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.textSecondary
  },
  tokenLineCode: {
    color: palette.hotGold,
    fontFamily: 'monospace',
    fontSize: 15,
    fontWeight: '800'
  },
  tokenLineReceipt: {
    color: palette.textMuted,
    fontSize: 11,
    marginTop: 4
  }
});

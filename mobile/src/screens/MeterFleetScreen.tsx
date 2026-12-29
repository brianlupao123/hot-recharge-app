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
  Input,
  PageHeader,
  KeyboardSafeScroll
} from '../components/ui';
import { PreDebitConfirmModal } from '../components/PreDebitConfirmModal';
import { Tokens } from '../theme/tokens';
import { MeterFleetItem } from '../components/fleet/MeterFleetItem';
import { classifyPurchaseOutcome, formatUnitsLabel } from '../domain/services/purchaseOutcome';
import { useMeterFleetViewModel } from '../viewmodels/useMeterFleetViewModel';

export default function MeterFleetScreen() {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const vm = useMeterFleetViewModel();

  return (
    <KeyboardSafeScroll>
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader
          eyebrow="Electricity"
          icon="building"
          title="Multi-meter fleet"
          subtitle="Save the meters you pay for and buy electricity for several of them in one go. Each meter is checked before it is saved. If a batch stops part-way, you can resume it."
        />

        <Card style={styles.summaryCard}>
          <Card.Content>
            <View style={styles.summaryRow}>
              <View>
                <Text style={styles.summaryLabel}>Verified Properties</Text>
                <Text style={styles.summaryCount}>{vm.meters.length} Saved Meters</Text>
              </View>
              <View style={{ alignItems: 'flex-start', flexShrink: 1 }}>
                <TouchableOpacity
                  onPress={vm.toggleCurrency}
                  accessibilityRole="button"
                  accessibilityLabel={'Batch total in ' + vm.currency + '. Tap to switch currency.'}
                  style={{ minHeight: 48, justifyContent: 'center' }}
                >
                  <Text style={[styles.summaryLabel, { color: palette.hotGold, fontWeight: '700' }]}>
                    Batch total ({vm.currency}) · tap to switch
                  </Text>
                </TouchableOpacity>
                <Text style={styles.summaryTotal}>
                  {vm.currency} {vm.calculateTotal().toFixed(2)}
                </Text>
              </View>
            </View>
          </Card.Content>
        </Card>

        <Card style={{ marginBottom: Tokens.spacing.lg }}>
          <Card.Header>
            <Card.Title>Add &amp; Verify Property Meter</Card.Title>
            <Card.Description>Meters are verified against ZETDC before joining your fleet</Card.Description>
          </Card.Header>
          <Card.Content>
            <Input
              label="Property Label"
              placeholder="e.g. Main House or Warehouse"
              value={vm.newNickname}
              onChangeText={vm.setNewNickname}
            />
            <Input
              label="11-Digit ZETDC Meter Number"
              required
              placeholder="Enter 11-digit meter number"
              value={vm.newMeterNumber}
              onChangeText={vm.setNewMeterNumber}
              keyboardType="number-pad"
            />
            <Button
              variant="outline"
              size="md"
              loading={vm.addingMeter}
              disabled={vm.addingMeter || !vm.newMeterNumber.trim()}
              onPress={vm.addVerifiedMeter}
            >
              Verify &amp; Save Meter to Fleet
            </Button>
          </Card.Content>
        </Card>

        {vm.meters.length > 0 && (
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Select Meters &amp; Enter Amounts</Text>
            <TouchableOpacity onPress={vm.toggleAll}>
              <Text style={styles.toggleAllText}>Toggle All</Text>
            </TouchableOpacity>
          </View>
        )}

        {vm.meters.map((m) => (
          <MeterFleetItem
            key={m.id}
            meter={m}
            isSelected={!!vm.selectedMeters[m.id]}
            amount={vm.amounts[m.id] ?? ''}
            currency={vm.currency}
            error={vm.showErrors ? vm.plan.errors[m.id] : undefined}
            onToggleSelect={() => vm.toggleSelect(m.id)}
            onAmountChange={(v) => vm.setMeterAmount(m.id, v)}
            onRemove={() => vm.removeMeter(m.id)}
          />
        ))}

        <Button
          variant="primary"
          size="lg"
          loading={vm.loading}
          disabled={vm.loading || vm.selectedCount === 0}
          onPress={vm.handleBatchRecharge}
          style={styles.batchBtn}
        >
          Review Batch Checkout ({vm.currency} {vm.calculateTotal().toFixed(2)})
        </Button>

        {vm.batchResults.length > 0 && (
          <Card style={styles.batchResultCard}>
            <Card.Header>
              <Card.Title>Batch Execution Ledger ({vm.batchState?.batchId})</Card.Title>
              <Card.Description>
                Settled items are locked; retrying resumes only unresolved items
              </Card.Description>
            </Card.Header>
            <Card.Content>
              {vm.batchResults.map((r) => {
                const outcome = classifyPurchaseOutcome(
                  {
                    reference: r.reference || r.agentReference,
                    agentReference: r.agentReference,
                    status: r.status === 'UNSENT' ? undefined : r.status,
                    token: r.token,
                    kwh: r.kwh,
                    amount: r.amountCents / 100,
                    currency: r.currency,
                    target: r.meterNumber,
                    message: r.message
                  },
                  r.productId
                );
                const variant =
                  outcome.kind === 'DELIVERED'
                    ? 'success'
                    : outcome.kind === 'DECLINED'
                    ? 'error'
                    : 'warning';
                return (
                  <View key={r.meterId} style={styles.tokenLine}>
                    <View style={styles.tokenLineTop}>
                      <Text style={styles.tokenLineMeter}>
                        Meter: {r.meterNumber} ({r.currency} {(r.amountCents / 100).toFixed(2)})
                      </Text>
                      <Badge variant={variant} label={outcome.kind.replace(/_/g, ' ')} size="sm" />
                    </View>
                    {r.token ? (
                      <Text style={styles.tokenLineCode}>{r.token}</Text>
                    ) : (
                      <Text style={styles.tokenLineReceipt}>{outcome.detail}</Text>
                    )}
                    <Text style={styles.tokenLineReceipt}>
                      Units: {formatUnitsLabel(r.kwh)} • Ref: {r.agentReference}
                      {r.receiptNumber ? ` • Receipt: ${r.receiptNumber}` : ''}
                    </Text>
                  </View>
                );
              })}
            </Card.Content>
          </Card>
        )}

        <PreDebitConfirmModal
          review={vm.debit.review}
          onCancel={vm.debit.cancel}
          onConfirm={vm.debit.confirm}
        />
      </Container>
    </KeyboardSafeScroll>
  );
}

const createStyles = (palette: HotPalette) =>
  StyleSheet.create({
    summaryCard: {
      marginBottom: Tokens.spacing.lg,
      borderColor: palette.warningBorder
    },
    summaryRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: Tokens.spacing.sm
    },
    summaryLabel: {
      fontSize: 14,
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
      fontSize: 15,
      fontWeight: '800',
      color: palette.textPrimary
    },
    toggleAllText: {
      fontSize: 14,
      fontWeight: '700',
      color: palette.hotGold
    },
    batchBtn: {
      marginTop: Tokens.spacing.md,
      marginBottom: Tokens.spacing.lg
    },
    batchResultCard: {
      borderColor: palette.successBorder,
      marginBottom: Tokens.spacing.lg
    },
    tokenLine: {
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: palette.surfaceBorder
    },
    tokenLineTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 4
    },
    tokenLineMeter: {
      fontSize: 14,
      fontWeight: '700',
      color: palette.textPrimary
    },
    tokenLineCode: {
      fontSize: 16,
      fontWeight: '900',
      color: palette.hotGold,
      letterSpacing: 1.2,
      marginVertical: 4
    },
    tokenLineReceipt: {
      fontSize: 14,
      color: palette.textSecondary
    }
  });

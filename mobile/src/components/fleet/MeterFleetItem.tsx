import { useMemo } from 'react';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { useHotTheme } from '../../context/ThemeContext';
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Card, Input, Badge, Button, Icon } from '../ui';
import type { Currency, SavedMeter } from '../../domain/entities/recharge';
import { Tokens } from '../../theme/tokens';

export interface MeterFleetItemProps {
  meter: SavedMeter;
  isSelected: boolean;
  amount: string;
  currency?: Currency;
  error?: string;
  onToggleSelect: () => void;
  onAmountChange: (amount: string) => void;
  onRemove?: () => void;
}

export function MeterFleetItem({
  meter,
  isSelected,
  amount,
  currency = 'USD',
  error,
  onToggleSelect,
  onAmountChange,
  onRemove
}: MeterFleetItemProps) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);

  return (
    <Card style={[styles.meterCard, isSelected && styles.meterCardSelected]}>
      <Card.Content>
        <View style={styles.meterHeader}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onToggleSelect}
            style={[styles.meterLeft, { flex: 1 }]}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isSelected }}
            accessibilityLabel={`Select meter ${meter.meterNumber}`}
          >
            <View style={[styles.checkboxBox, isSelected && styles.checkboxBoxActive]}>
              {isSelected && <Icon name="check" size={16} color={palette.textInverse} strokeWidth={3} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.nickname}>{meter.nickname}</Text>
              <Text style={styles.meterNumber}>Meter: {meter.meterNumber}</Text>
              <Text style={styles.customerName}>Verified Holder: {meter.customerName}</Text>
            </View>
          </TouchableOpacity>
          <View style={{ alignItems: 'flex-end', gap: 6 }}>
            <Badge variant="info" label="VERIFIED" size="sm" />
            {onRemove && (
              <Button variant="ghost" size="sm" onPress={onRemove}>
                Remove
              </Button>
            )}
          </View>
        </View>

        {isSelected && (
          <View style={styles.amountInputRow}>
            <Input
              label={`Recharge Amount (${currency})`}
              required
              placeholder={`Enter ${currency} amount`}
              value={amount}
              error={error}
              onChangeText={onAmountChange}
              keyboardType="decimal-pad"
            />
          </View>
        )}
      </Card.Content>
    </Card>
  );
}

const createStyles = (palette: HotPalette) =>
  StyleSheet.create({
    meterCard: {
      marginBottom: Tokens.spacing.sm
    },
    meterCardSelected: {
      borderColor: palette.accent,
      borderWidth: 2,
      backgroundColor: palette.accentSubtle
    },
    meterHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start'
    },
    meterLeft: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: Tokens.spacing.sm
    },
    checkboxBox: {
      width: 24,
      height: 24,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: palette.controlBorder,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2
    },
    checkboxBoxActive: {
      backgroundColor: palette.accent,
      borderColor: palette.accent
    },
    checkMark: {
      color: palette.textInverse,
      fontSize: 14,
      fontWeight: '900'
    },
    nickname: {
      fontSize: 15,
      fontWeight: '800',
      color: palette.textPrimary
    },
    meterNumber: {
      fontSize: 14,
      color: palette.hotGold,
      fontWeight: '700',
      marginTop: 2
    },
    customerName: {
      fontSize: 14,
      color: palette.textSecondary,
      marginTop: 2
    },
    amountInputRow: {
      marginTop: Tokens.spacing.md,
      paddingTop: Tokens.spacing.sm,
      borderTopWidth: 1,
      borderTopColor: palette.surfaceBorder
    }
  });

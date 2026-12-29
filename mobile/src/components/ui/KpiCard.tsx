import { useMemo } from 'react';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { useHotTheme } from '../../context/ThemeContext';
import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Tokens } from '../../theme/tokens';
import { Card } from './Card';
import { Badge, BadgeVariant } from './Badge';
import { isZeroAmount } from './kpiTone';

export interface KpiCardProps {
  label: string;
  value: string;
  subtitle?: string;
  badge?: { label: string; variant?: BadgeVariant };
  valueColor?: string;
  borderColor?: string;
  style?: ViewStyle;
}

export function KpiCard({
  label,
  value,
  subtitle,
  badge,
  valueColor,
  borderColor,
  style
}: KpiCardProps) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  // A figure of zero is never tinted: colour would suggest something to act on when there is nothing.
  const tinted = !isZeroAmount(value);
  return (
    <Card style={[styles.card, tinted && borderColor ? { borderColor } : null, style]}>
      <Card.Content>
        <View style={styles.topRow}>
          <Text style={styles.label}>{label}</Text>
          {badge && <Badge variant={badge.variant || 'brand'} label={badge.label} size="sm" />}
        </View>
        <Text style={[styles.value, tinted && valueColor ? { color: valueColor } : null]}>{value}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </Card.Content>
    </Card>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 240
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Tokens.spacing.xs
  },
  label: {
    fontSize: Tokens.typography?.labelSmall?.fontSize || 11,
    color: palette.textSecondary,
    fontWeight: '600'
  },
  value: {
    fontSize: 26,
    fontWeight: '900',
    color: palette.textPrimary,
    marginVertical: 4
  },
  subtitle: {
    fontSize: Tokens.typography?.bodySmall?.fontSize || 12,
    color: palette.textMuted
  }
});

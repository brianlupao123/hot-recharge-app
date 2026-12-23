import { useMemo } from 'react';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { useHotTheme } from '../../context/ThemeContext';
import React, { ReactNode } from 'react';
import { View, Text, StyleSheet, TextStyle, ViewStyle } from 'react-native';
import { Tokens } from '../../theme/tokens';

export interface DataRowProps {
  label: string;
  value?: string | ReactNode;
  valueColor?: string;
  isMonospace?: boolean;
  highlight?: boolean;
  style?: ViewStyle;
}

export function DataRow({
  label,
  value,
  valueColor,
  isMonospace,
  highlight,
  style
}: DataRowProps) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  // Long values (names, meter numbers, institutions) get their own line so they never collide with the label on narrow phones.
  const stacked = typeof value === 'string' && (value.length > 24 || label.length + value.length > 38);
  return (
    <View style={[styles.row, stacked ? styles.rowStacked : null, highlight ? styles.highlightRow : null, style]}>
      <Text style={[styles.label, stacked ? styles.labelStacked : null, highlight ? styles.highlightLabel : null]}>{label}</Text>
      {typeof value === 'string' ? (
        <Text
          selectable
          style={[
            styles.value,
            stacked ? styles.valueStacked : null,
            valueColor ? { color: valueColor } : null,
            isMonospace ? styles.monospace : null,
            highlight ? styles.highlightValue : null
          ]}
        >
          {value}
        </Text>
      ) : (
        value
      )}
    </View>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: palette.surfaceBorder
  },
  rowStacked: {
    flexDirection: 'column',
    gap: 2
  },
  labelStacked: {
    maxWidth: '100%'
  },
  valueStacked: {
    flex: 0,
    textAlign: 'left',
    alignSelf: 'stretch'
  },
  label: {
    fontSize: 14,
    color: palette.textSecondary,
    fontWeight: '500',
    flexShrink: 0,
    maxWidth: '46%'
  },
  value: {
    fontVariant: ['tabular-nums'],
    fontSize: 16,
    color: palette.textPrimary,
    fontWeight: '700',
    flex: 1,
    textAlign: 'right'
  },
  monospace: {
    fontFamily: 'monospace',
    letterSpacing: 0.5
  },
  highlightRow: {
    marginTop: 4,
    borderBottomWidth: 0,
    paddingVertical: 10
  },
  highlightLabel: {
    fontSize: 16,
    fontWeight: '800',
    color: palette.textPrimary
  },
  highlightValue: {
    fontSize: 17,
    fontWeight: '900',
    color: palette.hotGold
  }
});

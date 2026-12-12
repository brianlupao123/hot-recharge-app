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
  return (
    <View style={[styles.row, highlight ? styles.highlightRow : null, style]}>
      <Text style={[styles.label, highlight ? styles.highlightLabel : null]}>{label}</Text>
      {typeof value === 'string' ? (
        <Text
          style={[
            styles.value,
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
    borderBottomColor: 'rgba(255, 255, 255, 0.05)'
  },
  label: {
    fontSize: 13,
    color: palette.textSecondary,
    fontWeight: '500',
    flexShrink: 0,
    maxWidth: '46%'
  },
  value: {
    fontSize: 13,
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
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF'
  },
  highlightValue: {
    fontSize: 17,
    fontWeight: '900',
    color: palette.hotGold
  }
});

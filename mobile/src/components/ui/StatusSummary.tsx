import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useHotTheme } from '../../context/ThemeContext';
import { Tokens } from '../../theme/tokens';
import { toneColors, type Tone } from '../../theme/componentColors';

export interface StatusSummaryItem {
  /** Short status name, for example "Waiting offline". */
  label: string;
  /** What this status means for the person, in plain words. */
  meaning: string;
  count: number;
  tone?: Tone;
}

export interface StatusSummaryProps {
  items: StatusSummaryItem[];
}

/**
 * Presentation-only roll-up of statuses. Each row has a tone-coloured left rule, the label and its
 * plain-words meaning, and a tabular count. The label and meaning carry the status, never colour alone.
 */
export function StatusSummary({ items }: StatusSummaryProps) {
  const { colors } = useHotTheme();
  const rows = useMemo(
    () => items.map(item => ({ item, tone: toneColors(colors, item.tone ?? 'info') })),
    [items, colors]
  );
  return (
    <View accessibilityRole="summary" style={styles.list}>
      {rows.map(({ item, tone }) => (
        <View
          key={item.label}
          accessible
          accessibilityLabel={`${item.label}: ${item.count}. ${item.meaning}`}
          style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder, borderLeftColor: tone.text }]}
        >
          <View style={styles.copy}>
            <Text style={[styles.label, { color: colors.textPrimary }]}>{item.label}</Text>
            <Text style={[styles.meaning, { color: colors.textSecondary }]}>{item.meaning}</Text>
          </View>
          <View style={[styles.pill, { backgroundColor: tone.bg, borderColor: tone.border }]}>
            <Text style={[styles.count, { color: tone.text }]}>{item.count}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Tokens.spacing.sm, marginBottom: Tokens.spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Tokens.spacing.sm,
    padding: Tokens.spacing.md,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderRadius: Tokens.radii.sm
  },
  copy: { flex: 1, gap: 2 },
  label: { fontSize: 16, fontWeight: '800' },
  meaning: { fontSize: 14, lineHeight: 20 },
  pill: {
    minWidth: 48,
    minHeight: 32,
    paddingHorizontal: Tokens.spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: Tokens.radii.sm
  },
  count: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] }
});

import { useMemo } from 'react';
import type { HotPalette } from '../theme/sunlightVendorTheme';
import { useHotTheme } from '../context/ThemeContext';
import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Colors } from '../theme/theme';

interface Props {
  navigation: any;
  onQuickZesaRecharge: () => void;
  onQuickAirtimeRecharge: () => void;
}

export default function ExecutiveSpeedBar({
  navigation,
  onQuickZesaRecharge,
  onQuickAirtimeRecharge
}: Props) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>⚡ Instant Services & Quick Actions</Text>
        <Text style={styles.badge}>Live 1-Tap</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll}>
        <TouchableOpacity style={[styles.pill, { borderColor: palette.zesaAmber }]} onPress={onQuickZesaRecharge}>
          <Text style={styles.pillEmoji}>⚡</Text>
          <Text style={styles.pillText}>Buy ZESA Electricity</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.pill, { borderColor: palette.hotRed }]} onPress={onQuickAirtimeRecharge}>
          <Text style={styles.pillEmoji}>📱</Text>
          <Text style={styles.pillText}>Econet $5 Airtime</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.pill, { borderColor: palette.hotGold }]}
          onPress={() => navigation.navigate('Fleet')}
        >
          <Text style={styles.pillEmoji}>🏢</Text>
          <Text style={styles.pillText}>Multi-Meter Fleet</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.pill, { borderColor: palette.zesaGreen }]}
          onPress={() => navigation.navigate('Analytics')}
        >
          <Text style={styles.pillEmoji}>📊</Text>
          <Text style={styles.pillText}>Tax Reports & Invoices</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.pill, { borderColor: Colors.cszBlue }]}
          onPress={() => navigation.navigate('Agent')}
        >
          <Text style={styles.pillEmoji}>🏪</Text>
          <Text style={styles.pillText}>Reseller Float Console</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  container: {
    backgroundColor: '#0F1420',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 16
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8
  },
  title: {
    fontSize: 12,
    fontWeight: '800',
    color: '#CBD5E1',
    letterSpacing: 0.5
  },
  badge: {
    fontSize: 10,
    fontWeight: '700',
    color: palette.zesaGreen,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10
  },
  scroll: {
    flexDirection: 'row'
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surface,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 8
  },
  pillEmoji: {
    fontSize: 14,
    marginRight: 6
  },
  pillText: {
    color: palette.textPrimary,
    fontSize: 12,
    fontWeight: '700'
  }
});

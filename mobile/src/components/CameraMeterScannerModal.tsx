import { useMemo } from 'react';
import type { HotPalette } from '../theme/sunlightVendorTheme';
import { useHotTheme } from '../context/ThemeContext';
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Dialog, Button, Icon } from './ui';
import { Colors } from '../theme/theme';

interface Props {
  visible: boolean;
  onDismiss: () => void;
  onMeterScanned: (meterNumber: string) => void;
}

const SAMPLE_CARDS = [
  { name: 'Sample meter card 1', code: '04192837461' },
  { name: 'Sample meter card 2', code: '37194820194' },
  { name: 'Sample meter card 3', code: '14920194821' }
];

export default function CameraMeterScannerModal({ visible, onDismiss, onMeterScanned }: Props) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    if (visible) {
      setScanning(true);
      const timer = setTimeout(() => {
        setScanning(false);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [visible]);

  const selectMeter = (meter: string) => {
    onMeterScanned(meter);
    onDismiss();
  };

  return (
    <Dialog
      visible={visible}
      title="Scan ZETDC meter card"
      onDismiss={onDismiss}
      actions={<Button variant="outline" onPress={onDismiss}>Cancel</Button>}
    >
      <Text style={styles.sub}>
        Point your camera at the barcode or numeric card on your prepaid meter. Zero typing in the dark.
      </Text>

      {/* Camera viewfinder preview */}
      <View style={styles.viewfinder}>
        <View style={styles.scanReticle}>
          <View style={[styles.corner, styles.tl]} />
          <View style={[styles.corner, styles.tr]} />
          <View style={[styles.corner, styles.bl]} />
          <View style={[styles.corner, styles.br]} />
          {scanning && <View style={styles.laserLine} />}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name={scanning ? 'search' : 'checkCircle'} size={18} color={palette.hotGold} />
            <Text style={styles.reticleText}>
              {scanning ? 'Scanning the meter card…' : 'Meter detected'}
            </Text>
          </View>
        </View>
      </View>

      {/* One-tap sample cards for demonstrations */}
      <Text style={styles.presetTitle}>Or choose a sample card</Text>
      {SAMPLE_CARDS.map(card => (
        <TouchableOpacity
          key={card.code}
          style={styles.presetItem}
          accessibilityRole="button"
          accessibilityLabel={`Use ${card.name}, meter ${card.code}`}
          onPress={() => selectMeter(card.code)}
        >
          <Text style={styles.presetName}>{card.name}</Text>
          <Text style={styles.presetCode}>{card.code}</Text>
        </TouchableOpacity>
      ))}
    </Dialog>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  dialog: {
    backgroundColor: palette.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.hotGold
  },
  title: {
    color: palette.hotGold,
    fontWeight: '800',
    fontSize: 18
  },
  sub: {
    color: palette.textSecondary,
    fontSize: 14,
    marginBottom: 12
  },
  viewfinder: {
    height: 150,
    backgroundColor: palette.viewfinder,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
    position: 'relative'
  },
  scanReticle: {
    width: '80%',
    height: 90,
    borderWidth: 1,
    borderColor: palette.surfaceBorderStrong,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative'
  },
  laserLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: palette.alertRed
  },
  reticleText: {
    color: palette.hotGold,
    fontSize: 14,
    fontWeight: '700'
  },
  corner: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderColor: palette.hotGold
  },
  tl: { top: -2, left: -2, borderTopWidth: 2, borderLeftWidth: 2 },
  tr: { top: -2, right: -2, borderTopWidth: 2, borderRightWidth: 2 },
  bl: { bottom: -2, left: -2, borderBottomWidth: 2, borderLeftWidth: 2 },
  br: { bottom: -2, right: -2, borderBottomWidth: 2, borderRightWidth: 2 },
  presetTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.textPrimary,
    marginBottom: 8
  },
  presetItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: palette.surfaceElevated,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: palette.border
  },
  presetName: {
    fontSize: 14,
    color: palette.textPrimary
  },
  presetCode: {
    fontSize: 14,
    fontWeight: '800',
    color: palette.hotGold,
    fontFamily: 'monospace'
  }
});

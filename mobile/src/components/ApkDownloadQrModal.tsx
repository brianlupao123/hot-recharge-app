import { useMemo } from 'react';
import type { HotPalette } from '../theme/sunlightVendorTheme';
import { useHotTheme } from '../context/ThemeContext';
import React from 'react';
import {
  Modal,
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Linking,
  Platform,
  Clipboard,
  Alert
} from 'react-native';
import { Button, Badge, Icon } from './ui';
import { Tokens } from '../theme/tokens';
import { isolatedPreview } from '../core/config/endpoints';

export const PERMANENT_DOWNLOAD_HUB_URL = 'https://hot-recharge-zimbabwe.vercel.app/download.html';
export const CURRENT_EAS_BUILD_URL = PERMANENT_DOWNLOAD_HUB_URL;

export interface ApkDownloadQrModalProps {
  visible: boolean;
  onClose: () => void;
}

export function ApkDownloadQrModal({ visible, onClose }: ApkDownloadQrModalProps) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  if (isolatedPreview) return null;
  const handleOpenDownload = () => {
    Linking.openURL(CURRENT_EAS_BUILD_URL);
  };

  const handleCopyLink = () => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(PERMANENT_DOWNLOAD_HUB_URL);
    } else if (Clipboard && Clipboard.setString) {
      Clipboard.setString(PERMANENT_DOWNLOAD_HUB_URL);
    }
    Alert.alert('Install link copied', PERMANENT_DOWNLOAD_HUB_URL);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.topRow}>
            <Badge variant="success" icon="check" label="SIGNED ANDROID APK READY" size="sm" />
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Close">
              <Icon name="x" size={20} color={palette.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text style={styles.title}>Scan to install the Android app</Text>
          <Text style={styles.subtitle}>
            Point your Android phone camera at this QR code to install HOT Recharge.
            It works on Android 7.0 and newer, including phones with little memory.
          </Text>

          <View style={styles.qrFrame}>
            <Image
              source={require('../../assets/apk-qr.png')}
              style={styles.qrImage}
              resizeMode="contain"
            />
          </View>

          <Text style={styles.urlCaption}>{PERMANENT_DOWNLOAD_HUB_URL}</Text>

          <View style={styles.actions}>
            <Button variant="primary" size="md" iconName="download" onPress={handleOpenDownload} fullWidth>
              Download signed Android APK
            </Button>
            <Button variant="outline" size="sm" iconName="copy" onPress={handleCopyLink} fullWidth>
              Copy install link
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: palette.scrim,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: palette.surface,
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: palette.surfaceBorderStrong,
    alignItems: 'center'
  },
  topRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12
  },
  closeBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: palette.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: {
    color: palette.textPrimary,
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center'
  },
  subtitle: {
    color: palette.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 16
  },
  qrFrame: {
    backgroundColor: palette.qrPaper,
    padding: 12,
    borderRadius: 16,
    width: 210,
    height: 210,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10
  },
  qrImage: {
    width: 186,
    height: 186
  },
  urlCaption: {
    color: palette.hotGold,
    fontSize: 14,
    fontFamily: 'monospace',
    marginBottom: 16,
    textAlign: 'center'
  },
  actions: {
    width: '100%',
    gap: 8
  }
});

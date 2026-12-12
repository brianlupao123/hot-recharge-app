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
import { Button, Badge } from './ui';
import { Tokens } from '../theme/tokens';

export const PERMANENT_DOWNLOAD_HUB_URL = 'https://hot-recharge-zimbabwe.vercel.app/download.html';
export const CURRENT_EAS_BUILD_URL =
  'https://expo.dev/accounts/lupao/projects/hot-recharge-app/builds/b3854aa0-ea6a-4136-a02c-8e808a7dc2fe';

export interface ApkDownloadQrModalProps {
  visible: boolean;
  onClose: () => void;
}

export function ApkDownloadQrModal({ visible, onClose }: ApkDownloadQrModalProps) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const handleOpenDownload = () => {
    Linking.openURL(CURRENT_EAS_BUILD_URL);
  };

  const handleCopyLink = () => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(PERMANENT_DOWNLOAD_HUB_URL);
    } else if (Clipboard && Clipboard.setString) {
      Clipboard.setString(PERMANENT_DOWNLOAD_HUB_URL);
    }
    Alert.alert('Install Link Copied! 📲', PERMANENT_DOWNLOAD_HUB_URL);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.topRow}>
            <Badge variant="success" label="✓ SIGNED ANDROID APK READY" size="sm" />
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.title}>Scan to Install Native Android App</Text>
          <Text style={styles.subtitle}>
            Point your Android phone camera at this QR code to install HOT Recharge natively
            (Android 7.0+ API 24, &lt;2GB RAM optimized, MVVM V3 API).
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
            <Button variant="primary" size="md" onPress={handleOpenDownload} fullWidth>
              ⬇ Direct Download Signed Android APK
            </Button>
            <Button variant="outline" size="sm" onPress={handleCopyLink} fullWidth>
              📋 Copy Permanent QR Install URL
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
    backgroundColor: 'rgba(5, 8, 15, 0.84)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#0F1522',
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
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
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  closeText: {
    color: '#CBD5E1',
    fontSize: 14,
    fontWeight: '800'
  },
  title: {
    color: palette.textPrimary,
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center'
  },
  subtitle: {
    color: palette.textSecondary,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 16
  },
  qrFrame: {
    backgroundColor: '#FFFFFF',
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
    fontSize: 11,
    fontFamily: 'monospace',
    marginBottom: 16,
    textAlign: 'center'
  },
  actions: {
    width: '100%',
    gap: 8
  }
});

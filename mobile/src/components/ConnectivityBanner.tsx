import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useHotTheme } from '../context/ThemeContext';
import { Tokens } from '../theme/tokens';
import { toneColors } from '../theme/componentColors';
import { useConnectivity } from '../viewmodels/useConnectivity';
import { useOutboxCount } from '../viewmodels/useOutboxCount';
import { pendingOrdersText } from '../copy/plainWords';
import { Icon, type IconName } from './ui/Icon';

export function ConnectivityBanner({ onOpenVault }: { onOpenVault: () => void }) {
  const { colors } = useHotTheme();
  const connectivity = useConnectivity();
  const pending = useOutboxCount();
  const pendingText = pendingOrdersText(pending);
  const healthy = connectivity.state === 'online' || connectivity.state === 'checking';

  // Healthy and nothing saved on the phone: say nothing.
  if (healthy && pending === 0) return null;

  const copy: { title: string; body: string; icon: IconName; tone: ReturnType<typeof toneColors> } = healthy
    ? {
        title: pending === 1 ? '1 order waiting to be sent' : `${pending} orders waiting to be sent`,
        body: pendingText,
        icon: 'clock',
        tone: toneColors(colors, 'info')
      }
    : connectivity.state === 'throttled'
      ? {
          title: 'Busy right now. Please wait a moment',
          body: `Too many requests were sent. We will try again in ${connectivity.retryAfterSeconds || 60} seconds. Your saved Vault receipts are still available.`,
          icon: 'clock',
          tone: toneColors(colors, 'warning')
        }
      : connectivity.state === 'degraded'
        ? {
            title: 'The service is slow at the moment',
            body: 'We are trying again automatically. Check Vault for receipts that are already confirmed.',
            icon: 'alert',
            tone: toneColors(colors, 'warning')
          }
        : {
            title: 'You look offline',
            body: 'You need a connection to buy. Saved tokens and receipts in Vault still work.',
            icon: 'wifiOff',
            tone: toneColors(colors, 'danger')
          };

  return (
    <View
      accessibilityRole="alert"
      style={[styles.banner, { backgroundColor: copy.tone.bg, borderColor: copy.tone.border, borderWidth: 2 }]}
    >
      <View style={styles.head}>
        <Icon name={copy.icon} size={22} color={copy.tone.text} />
        <View style={styles.textWrap}>
          <Text style={[styles.title, { color: copy.tone.text }]}>{copy.title}</Text>
          <Text style={[styles.body, { color: copy.tone.text }]}>{copy.body}</Text>
          {!healthy && pendingText ? <Text style={[styles.body, { color: copy.tone.text, fontWeight: '700' }]}>{pendingText}</Text> : null}
        </View>
      </View>
      <View style={styles.actions}>
        {!healthy ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Check the connection again"
            disabled={connectivity.isChecking}
            onPress={() => void connectivity.checkNow()}
            style={[styles.button, { borderColor: copy.tone.text }]}
          >
            <Text style={[styles.buttonText, { color: copy.tone.text }]}>
              {connectivity.isChecking ? 'Checking…' : 'Try again'}
            </Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Open Vault"
          onPress={onOpenVault}
          style={[styles.button, { borderColor: copy.tone.text }]}
        >
          <Text style={[styles.buttonText, { color: copy.tone.text }]}>Open Vault</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderWidth: 1,
    borderRadius: Tokens.radii.md,
    padding: Tokens.spacing.md,
    marginBottom: Tokens.spacing.md,
    gap: Tokens.spacing.sm
  },
  head: {
    flexDirection: 'row',
    gap: Tokens.spacing.sm
  },
  textWrap: {
    flex: 1,
    gap: 2
  },
  title: {
    ...Tokens.typography.caption,
    fontWeight: '700'
  },
  body: {
    ...Tokens.typography.caption
  },
  actions: {
    flexDirection: 'row',
    gap: Tokens.spacing.sm
  },
  button: {
    minHeight: 48,
    minWidth: 88,
    paddingHorizontal: Tokens.spacing.md,
    borderWidth: 1,
    borderRadius: Tokens.radii.sm,
    alignItems: 'center',
    justifyContent: 'center'
  },
  buttonText: {
    ...Tokens.typography.caption,
    fontWeight: '700'
  }
});

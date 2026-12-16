import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useHotTheme } from '../context/ThemeContext';
import { Tokens } from '../theme/tokens';
import { useConnectivity } from '../viewmodels/useConnectivity';

export function ConnectivityBanner({ onOpenVault }: { onOpenVault: () => void }) {
  const { colors } = useHotTheme();
  const connectivity = useConnectivity();

  if (connectivity.state === 'online' || connectivity.state === 'checking') {
    return null;
  }

  const copy =
    connectivity.state === 'throttled'
      ? {
          title: 'Too many requests — pausing checks',
          body: `The gateway asked us to wait ${connectivity.retryAfterSeconds || 60}s before retrying. Your saved Vault receipts remain available.`,
          accent: Tokens.colors.zesaAmber
        }
      : connectivity.state === 'degraded'
        ? {
            title: 'Gateway temporarily degraded',
            body: 'We are backing off automatically while the ledger recovers. Check Vault for already confirmed receipts.',
            accent: Tokens.colors.zesaAmber
          }
        : {
            title: 'You appear offline',
            body: 'Live purchases need a gateway connection. Saved Vault tokens and receipts stay available locally.',
            accent: Tokens.colors.alertRed
          };

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.banner,
        {
          backgroundColor: colors.surfaceElevated,
          borderColor: copy.accent
        }
      ]}
    >
      <View style={styles.textWrap}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>{copy.title}</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>{copy.body}</Text>
      </View>
      <View style={styles.actions}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Retry gateway connection"
          disabled={connectivity.isChecking}
          onPress={() => void connectivity.checkNow()}
          style={[styles.button, { borderColor: colors.surfaceBorderStrong }]}
        >
          <Text style={[styles.buttonText, { color: colors.textPrimary }]}>
            {connectivity.isChecking ? 'Checking...' : 'Retry'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Open offline receipt vault"
          onPress={onOpenVault}
          style={[styles.button, { borderColor: copy.accent }]}
        >
          <Text style={[styles.buttonText, { color: copy.accent }]}>Vault</Text>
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
  textWrap: {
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

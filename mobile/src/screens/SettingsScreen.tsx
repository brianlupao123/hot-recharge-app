import React from 'react';
import { View, Text } from 'react-native';
import { useHotTheme } from '../context/ThemeContext';
import { Container, KeyboardSafeScroll, PageHeader, Card, Button, ConfirmDialog } from '../components/ui';
import { ThemeToggle } from '../components/ThemeToggle';
import { AccountProfileCard } from '../components/wallet/AccountProfileCard';
import { ApkDownloadQrModal } from '../components/ApkDownloadQrModal';
import { Tokens } from '../theme/tokens';
import { SCREEN_COPY } from '../copy/plainWords';
import { useSettingsViewModel } from '../viewmodels/useSettingsViewModel';

export default function SettingsScreen() {
  const { colors } = useHotTheme();
  const vm = useSettingsViewModel();
  return (
    <KeyboardSafeScroll>
      <Container maxWidth={720} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader eyebrow="Account" icon="settings" title={SCREEN_COPY.settings.title} subtitle={SCREEN_COPY.settings.subtitle} />

        <Card style={{ marginBottom: Tokens.spacing.lg }}>
          <Card.Header>
            <Card.Title>Appearance</Card.Title>
            <Card.Description>Sunlight is brighter and easier to read outdoors. Match device follows your phone.</Card.Description>
          </Card.Header>
          <Card.Content>
            <ThemeToggle />
          </Card.Content>
        </Card>

        <AccountProfileCard account={vm.account} connection={vm.connection} pendingOrders={vm.pendingOrders} />

        <Card style={{ marginBottom: Tokens.spacing.lg }}>
          <Card.Header>
            <Card.Title>Get the Android app</Card.Title>
            <Card.Description>Scan a QR code to install HOT Recharge on another phone.</Card.Description>
          </Card.Header>
          <Card.Content>
            <Button variant="secondary" iconName="qr" onPress={vm.openQr} fullWidth>Show install QR code</Button>
          </Card.Content>
        </Card>

        <Card>
          <Card.Header>
            <Card.Title>Sign out</Card.Title>
            <Card.Description>Your Vault tokens stay saved on this phone.</Card.Description>
          </Card.Header>
          <Card.Content>
            <Button variant="danger" iconName="logout" onPress={vm.requestSignOut} fullWidth>Sign out</Button>
          </Card.Content>
        </Card>
        <View style={{ height: Tokens.spacing.xl }} />
        <Text style={{ color: colors.textMuted, fontSize: 14, textAlign: 'center' }}>HOT Recharge Zimbabwe</Text>

        <ConfirmDialog
          visible={vm.confirmingSignOut}
          title="Sign out?"
          message="You will need your phone number and PIN to sign in again. Tokens saved in your Vault stay on this phone."
          confirmLabel={vm.signingOut ? 'Signing out…' : 'Sign out'}
          tone="danger"
          onConfirm={() => void vm.confirmSignOut()}
          onCancel={vm.cancelSignOut}
        />
        <ApkDownloadQrModal visible={vm.qrVisible} onClose={vm.closeQr} />
      </Container>
    </KeyboardSafeScroll>
  );
}

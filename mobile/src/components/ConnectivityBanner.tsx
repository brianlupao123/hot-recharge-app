import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Card, Button } from './ui';
import { useHotTheme } from '../context/ThemeContext';
import { dialHotUssd, textHotSms } from '../core/network/ussdFallback';
import { useConnectivity } from '../viewmodels/useConnectivity';

export function ConnectivityBanner({ onOpenVault }: { onOpenVault: () => void }) {
  const connectivity = useConnectivity();
  const { colors } = useHotTheme();
  const [show, setShow] = useState(false);
  const [launchError, setLaunchError] = useState('');
  const launch = (action: () => Promise<unknown>, instructions: string) =>
    void action().catch(() => setLaunchError(instructions));
  const expanded = connectivity.online === false || connectivity.queued > 0 || show;

  if (!expanded) return <Button variant="ghost" onPress={() => setShow(true)}>No data? Dial *180#</Button>;
  return (
    <Card style={{ marginBottom: 16 }}>
      <Card.Header>
        <Card.Title>{connectivity.online === false ? 'Gateway unreachable' : 'Offline services'}</Card.Title>
        <Card.Description>{connectivity.queued} queued. The Vault keeps your receipts available on this device.</Card.Description>
      </Card.Header>
      <Card.Content>
        <View style={{ gap: 8 }}>
          <Button variant="secondary" onPress={() => launch(dialHotUssd, 'Open your phone dialler and enter *180#.')}>Dial HOT *180#</Button>
          <Button variant="secondary" onPress={() => launch(textHotSms, 'Open your messaging app and text 180.')}>SMS 180</Button>
          <Button variant="secondary" onPress={connectivity.sync} loading={connectivity.syncing} disabled={connectivity.syncing}>Sync queued transactions</Button>
          <Button variant="ghost" onPress={onOpenVault}>Open Offline Vault</Button>
          {!!(launchError || connectivity.message) && <Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary }}>{launchError || connectivity.message}</Text>}
        </View>
      </Card.Content>
    </Card>
  );
}

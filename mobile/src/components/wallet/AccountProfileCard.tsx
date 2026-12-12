import { ThemeToggle } from '../ThemeToggle';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Card, Button, Badge, DataRow } from '../ui';
import { UserProfile } from '../../types';
import { useWalletStyles } from './wallet.styles';
import { ApkDownloadQrModal } from '../ApkDownloadQrModal';

export interface AccountProfileCardProps {
  user: UserProfile | null;
  onSignOut: () => void;
}

export function AccountProfileCard({ user, onSignOut }: AccountProfileCardProps) {
  const walletStyles = useWalletStyles();
  const [qrVisible, setQrVisible] = useState(false);

  return (
    <Card style={walletStyles.sectionCard}>
      <Card.Header>
        <Card.Title>Account & Corporate Profile</Card.Title>
        <Card.Description>Enterprise credential verified for CSZ Hackathon 2026</Card.Description>
      </Card.Header>
      <Card.Content>
        <DataRow label="Account Holder" value={user?.fullName || user?.name || 'Brian Lupao'} />
        <DataRow label="Registered Phone" value={user?.phoneNumber || user?.phone || '+263 78 452 9134'} />
        <DataRow label="Institution / Dept" value={user?.institution || 'Africa University (Computer Science & IT)'} />
        <DataRow
          label="Assigned Role"
          value={<Badge variant="brand" label={user?.accountType || user?.role || 'Preview'} size="sm" />}
        />
        <DataRow
          label="HOT API V3 Mode"
          value={<Badge variant="success" label="CONNECTED / LIVE SANDBOX" size="sm" />}
        />

        <ThemeToggle />
        <View style={[walletStyles.signOutBox, { gap: 10 }]}>
          <Button
            variant="secondary"
            size="md"
            onPress={() => setQrVisible(true)}
            fullWidth
          >
            📲 Share Android APK Install QR Code
          </Button>
          <Button
            variant="outline"
            size="md"
            onPress={onSignOut}
            style={walletStyles.signOutBtn}
            fullWidth
          >
            Sign Out of Account
          </Button>
        </View>
      </Card.Content>

      <ApkDownloadQrModal visible={qrVisible} onClose={() => setQrVisible(false)} />
    </Card>
  );
}

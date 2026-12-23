import React from 'react';
import { Card, Badge, DataRow, type IconName } from '../ui';
import { pendingOrdersText } from '../../copy/plainWords';
import type { StatusTone } from '../../copy/plainWords';
import { useWalletStyles } from './wallet.styles';

export interface AccountProfileCardProps {
  account: { name: string; phone: string; institution: string; role: string; email: string };
  connection: { label: string; tone: StatusTone };
  pendingOrders: number;
}

const TONE_VARIANT = { success: 'success', warning: 'warning', danger: 'error', info: 'info' } as const;
const TONE_ICON: Record<StatusTone, IconName> = { success: 'checkCircle', warning: 'clock', danger: 'wifiOff', info: 'info' };

/** Account details. Every value comes from the signed-in session; missing values show a dash, never someone else's details. */
export function AccountProfileCard({ account, connection, pendingOrders }: AccountProfileCardProps) {
  const walletStyles = useWalletStyles();
  return (
    <Card style={walletStyles.sectionCard}>
      <Card.Header>
        <Card.Title>Your account</Card.Title>
        <Card.Description>The details on your HOT Recharge account.</Card.Description>
      </Card.Header>
      <Card.Content>
        <DataRow label="Name" value={account.name} />
        <DataRow label="Mobile number" value={account.phone} />
        {account.email ? <DataRow label="Email" value={account.email} /> : null}
        {account.institution ? <DataRow label="Organisation" value={account.institution} /> : null}
        <DataRow label="Account type" value={<Badge variant="brand" label={String(account.role)} size="sm" />} />
        <DataRow
          label="Connection"
          value={<Badge variant={TONE_VARIANT[connection.tone]} icon={TONE_ICON[connection.tone]} label={connection.label} size="sm" />}
        />
        {pendingOrders > 0 ? <DataRow label="Saved on this phone" value={pendingOrdersText(pendingOrders)} /> : null}
      </Card.Content>
    </Card>
  );
}

import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useHotTheme } from '../../context/ThemeContext';
import { Button, Card } from '../ui';
import type { AccountCategory } from '../../domain/entities/session';
import { getFinanceSummary } from '../../data/repositories/assistantRepository';

const profiles = {
  Individuals: { title: 'Quick actions', actions: [['Buy ZESA', 'ZESA'], ['Buy airtime', 'Airtime'], ['Open Vault', 'Vault']] },
  Retail: { title: 'Quick actions for your shop', actions: [['Open reseller POS', 'Agent'], ['Use Sunlight mode outdoors', 'sunlight']] },
  Corporates: { title: 'Quick actions for your business', actions: [['Manage meter fleet', 'Fleet'], ['Reports and tax receipts', 'Analytics']] },
  'API Users': { title: 'Quick actions for integrations', actions: [['Browse all products', 'Catalog'], ['View wallets', 'Wallet'], ['Check reconciliation', 'reconciliation']] }
} as const;

export function RoleHighlights({ role, navigate }: { role?: AccountCategory; navigate: (route: string) => void }) {
  const { colors, setMode } = useHotTheme();
  const profile = role ? profiles[role] ?? profiles.Individuals : profiles.Individuals;
  const [finance, setFinance] = useState('');
  const [working, setWorking] = useState(false);
  const run = async (route: string) => {
    if (route === 'sunlight') return setMode('sunlight');
    if (route !== 'reconciliation') return navigate(route);
    setWorking(true);
    try {
      const report = await getFinanceSummary();
      setFinance(report.counts.SUCCESS + ' completed, ' + report.counts.RESERVED + ' on hold, ' + report.counts.FAILED + ' failed');
    } catch (error) {
      setFinance(error instanceof Error ? error.message : 'Reconciliation is unavailable.');
    } finally { setWorking(false); }
  };
  return <Card style={{ marginBottom: 16 }}>
    <Card.Header><Card.Title>{profile.title}</Card.Title></Card.Header>
    <Card.Content>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {profile.actions.map(([label, route]) =>
          <Button key={route} variant="secondary" disabled={working && route === 'reconciliation'} onPress={() => run(route)}>{label}</Button>)}
      </View>
      {!!finance && role === 'API Users' && <Text accessibilityLiveRegion="polite" style={{ marginTop: 12, color: colors.textSecondary }}>{finance}</Text>}
    </Card.Content>
  </Card>;
}

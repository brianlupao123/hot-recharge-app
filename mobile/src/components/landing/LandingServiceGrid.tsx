import React from 'react';
import { Text, View } from 'react-native';
import { Container, Card, Button, Icon, type IconName } from '../ui';
import { useHotTheme } from '../../context/ThemeContext';
import { useResponsive } from '../../hooks/useResponsive';

const services: Array<{ icon: IconName; title: string; description: string }> = [
  { icon: 'zap', title: 'ZETDC electricity', description: 'Verify a meter, estimate units and buy a prepaid token.' },
  { icon: 'phone', title: 'Airtime and bundles', description: 'Recharge Econet, NetOne or Telecel with Universal Product #100 or a carrier package.' },
  { icon: 'wifi', title: 'TelOne', description: 'Pay for landline, broadband or LTE service.' },
  { icon: 'shield', title: 'Nyaradzo', description: 'Verify a policy and pay in USD or ZiG.' },
  { icon: 'wallet', title: 'Four StockAccounts', description: 'View separate USD and ZiG accounts for telecom and utility purchases.' },
  { icon: 'lock', title: 'Offline Vault', description: 'Find saved electricity tokens, airtime PINs and receipts without data.' }
];

export function LandingServiceGrid({ onServiceSelect }: { onServiceSelect: () => void }) {
  const { isWide } = useResponsive();
  const { colors } = useHotTheme();
  return (
    <Container style={{ paddingVertical: 36 }}>
      <Text accessibilityRole="header" style={{ color: colors.textPrimary, fontSize: 24, fontWeight: '800', marginBottom: 16 }}>Services</Text>
      <View style={{ flexDirection: isWide ? 'row' : 'column', flexWrap: isWide ? 'wrap' : 'nowrap', gap: 12 }}>
        {services.map(service => (
          <Card key={service.title} style={{ width: isWide ? '31%' : '100%', padding: 16 }}>
            <View style={{ marginBottom: 8 }}><Icon name={service.icon} size={28} color={colors.accent} /></View>
            <Card.Title>{service.title}</Card.Title>
            <Card.Description>{service.description}</Card.Description>
            <Button variant="ghost" accessibilityLabel={'Open ' + service.title} onPress={onServiceSelect}>Open service</Button>
          </Card>
        ))}
      </View>
    </Container>
  );
}

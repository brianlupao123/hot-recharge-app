import { useHotTheme } from '../../context/ThemeContext';
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Icon, type IconName } from '../ui';
import { useDashboardStyles } from './dashboard.styles';

export interface ServiceGridProps {
  onNavigate: (screen: string, params?: any) => void;
}

const SERVICES: Array<{ icon: IconName; title: string; subtitle: string; screen: string; params?: object }> = [
  { icon: 'zap', title: 'ZESA electricity', subtitle: 'Buy a prepaid token', screen: 'ZESA' },
  { icon: 'phone', title: 'Airtime', subtitle: 'Econet, NetOne, Telecel', screen: 'Airtime' },
  { icon: 'globe', title: 'Data and bundles', subtitle: 'WhatsApp and monthly data', screen: 'Airtime', params: { tab: 'bundles' } },
  { icon: 'lock', title: 'Vault', subtitle: 'Saved tokens and receipts', screen: 'Vault' },
  { icon: 'wifi', title: 'TelOne', subtitle: 'Landline, fibre and LTE', screen: 'Utilities', params: { provider: 'TELONE' } },
  { icon: 'shield', title: 'Nyaradzo', subtitle: 'Funeral policy payments', screen: 'Utilities', params: { provider: 'NYARADZO' } }
];

export function ServiceGrid({ onNavigate }: ServiceGridProps) {
  const { colors: palette } = useHotTheme();
  const dashboardStyles = useDashboardStyles();
  return (
    <View>
      <Text accessibilityRole="header" style={dashboardStyles.sectionTitle}>Services</Text>
      <View style={dashboardStyles.tilesGrid}>
        {SERVICES.map(service => (
          <TouchableOpacity
            key={service.title}
            style={dashboardStyles.tile}
            accessibilityRole="button"
            accessibilityLabel={`${service.title}. ${service.subtitle}`}
            onPress={() => onNavigate(service.screen, service.params)}
          >
            <View style={{ marginBottom: 6 }}><Icon name={service.icon} size={26} color={palette.accent} /></View>
            <Text style={dashboardStyles.tileTitle}>{service.title}</Text>
            <Text style={dashboardStyles.tileSubtitle}>{service.subtitle}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

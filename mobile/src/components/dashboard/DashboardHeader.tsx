import { ThemeToggle } from '../ThemeToggle';
import { useHotTheme } from '../../context/ThemeContext';
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { UserProfile, CurrencyType } from '../../types';
import { useDashboardStyles } from './dashboard.styles';

export interface DashboardHeaderProps {
  user: UserProfile | null;
  currency: CurrencyType;
  onToggleCurrency: () => void;
}

export function DashboardHeader({ user, currency, onToggleCurrency }: DashboardHeaderProps) {
  const { colors: palette } = useHotTheme();
  const dashboardStyles = useDashboardStyles();
  const displayName = user?.name || user?.fullName || 'My account';
  const displayPhone = user?.phone || user?.phoneNumber || '';

  return (
    <View style={dashboardStyles.header}>
      <View style={dashboardStyles.headerBrand}>
        <Text style={dashboardStyles.appName}>HOT<Text style={{ color: palette.textPrimary }}>recharge</Text></Text>
        <Text style={dashboardStyles.appSub}>
          {displayPhone ? `${displayName} (${displayPhone})` : displayName}
        </Text>
      </View>
      <ThemeToggle compact />
      <TouchableOpacity
        style={dashboardStyles.currencyToggle}
        onPress={onToggleCurrency}
      >
        <Text style={dashboardStyles.currencyToggleText}>Switch to {currency === 'USD' ? 'ZiG' : 'USD'}</Text>
      </TouchableOpacity>
    </View>
  );
}

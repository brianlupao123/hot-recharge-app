import React from 'react';
import { View, Text } from 'react-native';
import { useHotTheme } from '../../context/ThemeContext';

export function HelperBanner({ children }: { children: React.ReactNode }) {
  const { colors } = useHotTheme();
  return <View style={{ padding: 12, borderLeftWidth: 3, borderLeftColor: colors.hotRed,
    backgroundColor: colors.surfaceElevated, marginBottom: 12 }}>
    <Text style={{ color: colors.textSecondary, lineHeight: 21 }}>{children}</Text>
  </View>;
}

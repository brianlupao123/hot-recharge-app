import React from 'react';
import { View, Text } from 'react-native';
import { useHotTheme } from '../../context/ThemeContext';

export function HelperBanner({ children }: { children: React.ReactNode }) {
  const { colors } = useHotTheme();
  return <View style={{ padding: 12, borderLeftWidth: 4, borderLeftColor: colors.infoBorder,
    backgroundColor: colors.infoBg, borderRadius: 6, marginBottom: 12 }}>
    <Text style={{ color: colors.infoText, fontSize: 14, lineHeight: 21 }}>{children}</Text>
  </View>;
}

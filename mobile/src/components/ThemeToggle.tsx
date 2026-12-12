import React from 'react';
import { Pressable, Text } from 'react-native';
import { useHotTheme } from '../context/ThemeContext';

export function ThemeToggle() {
  const { colors, mode, toggle } = useHotTheme();
  const label = mode === 'dark' ? 'Sunlight' : 'Dark';
  return (
    <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={'Switch to ' + label + ' mode'}
      style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.surfaceBorderStrong,
        borderRadius: 24, backgroundColor: colors.surface }}>
      <Text style={{ color: colors.textPrimary, fontWeight: '700' }}>{mode === 'dark' ? '☀ ' : '☾ '}{label}</Text>
    </Pressable>
  );
}

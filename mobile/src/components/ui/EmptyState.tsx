import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useHotTheme } from '../../context/ThemeContext';
import { Tokens } from '../../theme/tokens';
import { Icon, type IconName } from './Icon';
import { Button } from './Button';

export interface EmptyStateProps {
  icon?: IconName;
  title: string;
  /** Say why it is empty and what the person can do next. */
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon = 'inbox', title, message, actionLabel, onAction }: EmptyStateProps) {
  const { colors } = useHotTheme();
  return (
    <View style={styles.box}>
      <View style={[styles.art, { backgroundColor: colors.accentSubtle }]}>
        <Icon name={icon} size={32} color={colors.accent} />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
      {message ? <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text> : null}
      {actionLabel && onAction ? <Button variant="secondary" onPress={onAction}>{actionLabel}</Button> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: Tokens.spacing.sm, paddingVertical: Tokens.spacing.xl, paddingHorizontal: Tokens.spacing.md },
  art: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  message: { fontSize: 16, lineHeight: 24, textAlign: 'center', maxWidth: 360 }
});

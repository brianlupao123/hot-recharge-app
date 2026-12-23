import React, { useMemo } from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { useHotTheme } from '../../context/ThemeContext';
import { Tokens } from '../../theme/tokens';
import { toneColors, type Tone } from '../../theme/componentColors';
import { Icon, type IconName } from './Icon';
import { Button } from './Button';

export interface NoticeProps {
  tone?: Tone;
  title?: string;
  children?: React.ReactNode;
  /** Optional single action, for example "Try again". */
  actionLabel?: string;
  onAction?: () => void;
  /** Announce to screen readers as soon as it appears. Use for errors and warnings that block progress. */
  live?: boolean;
  style?: StyleProp<ViewStyle>;
}

const TONE_ICON: Record<Tone, IconName> = {
  success: 'checkCircle',
  warning: 'alert',
  danger: 'xCircle',
  info: 'info'
};

/**
 * Inline message. Never colour alone: every tone has its own icon and the message is always words.
 * Say what happened and what to do next.
 */
export function Notice({ tone = 'info', title, children, actionLabel, onAction, live = false, style }: NoticeProps) {
  const { colors } = useHotTheme();
  const palette = useMemo(() => toneColors(colors, tone), [colors, tone]);
  return (
    <View
      accessibilityRole={live ? 'alert' : undefined}
      accessibilityLiveRegion={live ? 'polite' : undefined}
      style={[styles.box, { backgroundColor: palette.bg, borderColor: palette.border }, style]}
    >
      <View style={styles.icon}><Icon name={TONE_ICON[tone]} size={22} color={palette.text} /></View>
      <View style={styles.body}>
        {title ? <Text style={[styles.title, { color: palette.text }]}>{title}</Text> : null}
        {children ? (
          typeof children === 'string'
            ? <Text style={[styles.text, { color: palette.text }]}>{children}</Text>
            : children
        ) : null}
        {actionLabel && onAction ? (
          <View style={styles.action}>
            <Button variant="outline" size="sm" onPress={onAction}>{actionLabel}</Button>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    gap: Tokens.spacing.sm,
    padding: Tokens.spacing.md,
    borderRadius: Tokens.radii.sm,
    borderWidth: 1,
    marginBottom: Tokens.spacing.md
  },
  icon: { paddingTop: 1 },
  body: { flex: 1, gap: 4 },
  title: { fontSize: 16, fontWeight: '800' },
  text: { fontSize: 14, lineHeight: 20 },
  action: { marginTop: Tokens.spacing.xs, alignSelf: 'flex-start' }
});

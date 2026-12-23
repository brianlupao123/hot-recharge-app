import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ViewStyle, TextStyle, StyleProp } from 'react-native';
import { Tokens } from '../../theme/tokens';
import { useHotTheme } from '../../context/ThemeContext';
import { badgeColors, type BadgeVariant } from '../../theme/componentColors';
import { Icon, type IconName } from './Icon';

export type { BadgeVariant };

export interface BadgeProps {
  children?: React.ReactNode;
  label?: string;
  size?: 'sm' | 'md';
  variant?: BadgeVariant;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
  dot?: boolean;
  /** Status icon shown before the words, so status never relies on colour alone. */
  icon?: IconName;
}

/** A badge always carries words; colour only reinforces them. Colour roles live in theme/componentColors.ts. */
export function Badge({
  children,
  label,
  variant = 'neutral',
  style,
  labelStyle,
  dot = false,
  icon
}: BadgeProps) {
  const { colors: palette } = useHotTheme();
  const tone = useMemo(() => badgeColors(palette, variant), [palette, variant]);
  return (
    <View style={[styles.badge, { backgroundColor: tone.bg, borderColor: tone.border }, style]}>
      {icon ? <Icon name={icon} size={16} color={tone.text} /> : dot ? <View style={[styles.dot, { backgroundColor: tone.dot }]} /> : null}
      <Text style={[styles.label, { color: tone.text }, labelStyle]}>
        {children ?? label}
      </Text>
    </View>
  );
}

/** Same component under the template's name. */
export const Pill = Badge;

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: Tokens.radii.full,
    borderWidth: 1,
    gap: 6
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.2
  }
});

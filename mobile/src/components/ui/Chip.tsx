import React, { useMemo } from 'react';
import { Pressable, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { useHotTheme } from '../../context/ThemeContext';
import { Tokens } from '../../theme/tokens';
import { Icon, type IconName } from './Icon';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** `radio` when exactly one of a group can be chosen, `checkbox` when several can, `button` for filters that act. */
  role?: 'radio' | 'checkbox' | 'button';
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Choice chip: 48 dp tall. Selected is shown by fill, a thicker accent border and a check icon, never colour alone.
 */
export function Chip({ label, selected = false, onPress, role = 'radio', icon, disabled = false, style }: ChipProps) {
  const { colors } = useHotTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const state = role === 'button' ? { selected, disabled } : { selected, checked: selected, disabled };
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole={role}
      accessibilityState={state}
      accessibilityLabel={label}
      style={[styles.chip, selected && styles.selected, disabled && styles.disabled, style]}
    >
      {selected ? <Icon name="check" size={18} color={colors.accent} strokeWidth={3} /> : icon ? <Icon name={icon} size={18} color={colors.textSecondary} /> : null}
      <Text style={[styles.label, selected && styles.labelSelected]}>{label}</Text>
    </Pressable>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  chip: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: Tokens.spacing.md,
    borderRadius: Tokens.radii.full,
    borderWidth: 1,
    borderColor: palette.controlBorder,
    backgroundColor: palette.surface
  },
  selected: { borderColor: palette.accent, borderWidth: 2, backgroundColor: palette.accentSubtle },
  disabled: { opacity: 0.5 },
  label: { fontSize: 14, fontWeight: '600', color: palette.textSecondary },
  labelSelected: { color: palette.accent, fontWeight: '800' }
});

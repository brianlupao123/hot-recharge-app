import { useMemo } from 'react';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { useHotTheme } from '../../context/ThemeContext';
import React from 'react';
import {
  TouchableOpacity,
  Text,
  ActivityIndicator,
  StyleSheet,
  ViewStyle,
  TextStyle,
  StyleProp
} from 'react-native';
import { Tokens } from '../../theme/tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  children: React.ReactNode;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  labelStyle?: StyleProp<TextStyle>;
}

export function Button({
  children,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  icon,
  style,
  accessibilityLabel,
  labelStyle
}: ButtonProps) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const isActionDisabled = disabled || loading;

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityState={{ disabled: isActionDisabled, busy: loading }}
      accessibilityLabel={accessibilityLabel ?? (typeof children === 'string' || typeof children === 'number' ? String(children) : undefined)}
      onPress={isActionDisabled ? undefined : onPress}
      style={[
        styles.base,
        styles[variant],
        styles[size],
        fullWidth && styles.fullWidth,
        isActionDisabled && styles.disabled,
        style
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'outline' || variant === 'ghost' ? palette.primary : '#FFFFFF'}
        />
      ) : (
        <>
          {icon && <>{icon}</>}
          <Text
            style={[
              styles.labelBase,
              styles[`${variant}Label` as keyof typeof styles] as TextStyle,
              styles[`${size}Label` as keyof typeof styles] as TextStyle,
              labelStyle
            ]}
          >
            {children}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Tokens.radii.sm,
    gap: Tokens.spacing.xs
  },
  fullWidth: {
    width: '100%'
  },
  disabled: {
    opacity: 0.5
  },

  // Variants
  primary: {
    backgroundColor: palette.primary,
    borderWidth: 1,
    borderColor: palette.primary
  },
  secondary: {
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.surfaceBorderStrong
  },
  outline: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)'
  },
  ghost: {
    backgroundColor: 'transparent',
    borderWidth: 0
  },
  danger: {
    backgroundColor: palette.alertRed,
    borderWidth: 1,
    borderColor: palette.alertRed
  },

  // Sizes
  sm: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    minHeight: 48
  },
  md: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    minHeight: 48
  },
  lg: {
    paddingVertical: 14,
    paddingHorizontal: 24,
    minHeight: 52
  },

  // Labels
  labelBase: {
    fontWeight: '700',
    textAlign: 'center'
  },
  primaryLabel: {
    color: '#FFFFFF'
  },
  secondaryLabel: {
    color: palette.textPrimary
  },
  outlineLabel: {
    color: palette.textPrimary
  },
  ghostLabel: {
    color: palette.textSecondary
  },
  dangerLabel: {
    color: '#FFFFFF'
  },

  // Size Labels
  smLabel: {
    fontSize: 12
  },
  mdLabel: {
    fontSize: 14
  },
  lgLabel: {
    fontSize: 16
  }
});

import { useMemo } from 'react';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { useHotTheme } from '../../context/ThemeContext';
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput as RNTextInput,
  TextInputProps as RNTextInputProps,
  TouchableOpacity,
  StyleSheet,
  ViewStyle,
  StyleProp
} from 'react-native';
import { Platform } from 'react-native';
import { Tokens } from '../../theme/tokens';
import { Icon } from './Icon';

export interface InputProps extends RNTextInputProps {
  label?: string;
  required?: boolean;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  isPassword?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

export function Input({
  label,
  required = false,
  error,
  helperText,
  leftIcon,
  rightIcon,
  isPassword = false,
  containerStyle,
  style,
  ...props
}: InputProps) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const [secure, setSecure] = useState(isPassword);
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.container, containerStyle]}>
      {label && <Text style={styles.label}>{label}{required ? ' (required)' : ''}</Text>}

      <View
        style={[
          styles.inputWrapper,
          focused && styles.focusedWrapper,
          error ? styles.errorWrapper : null
        ]}
      >
        {leftIcon && <View style={styles.leftIconSlot}>{leftIcon}</View>}

        <RNTextInput
          accessibilityLabel={props.accessibilityLabel ?? label}
          placeholderTextColor={palette.textMuted}
          secureTextEntry={isPassword ? secure : props.secureTextEntry}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[styles.input, style]}
          {...props}
        />

        {isPassword ? (
          <TouchableOpacity
            style={[styles.rightIconSlot, styles.passwordToggle]}
            onPress={() => setSecure(!secure)}
            activeOpacity={0.7}
            accessibilityRole="button"
            // React Native's AccessibilityState has no `pressed`; aria-pressed is honoured by react-native-web and ignored natively,
            // where the changing label ("Show password" / "Hide password") already announces the state.
            {...({ 'aria-pressed': !secure } as object)}
            accessibilityLabel={secure ? 'Show password' : 'Hide password'}
            hitSlop={8}
          >
            <Text style={styles.eyeToggleText}>{secure ? 'Show' : 'Hide'}</Text>
          </TouchableOpacity>
        ) : rightIcon ? (
          <View style={styles.rightIconSlot}>{rightIcon}</View>
        ) : null}
      </View>

      {error ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
          <View style={{ paddingTop: 2 }}><Icon name="alert" size={16} color={palette.dangerText} /></View>
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.errorText, { flex: 1 }]}>{error}</Text>
        </View>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  container: {
    marginBottom: Tokens.spacing.md
  },
  label: {
    fontSize: Tokens.typography.labelMedium.fontSize,
    fontWeight: '600',
    color: palette.textSecondary,
    marginBottom: Tokens.spacing.xs
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.controlBorder,
    borderRadius: Tokens.radii.sm,
    minHeight: 48,
    paddingHorizontal: Tokens.spacing.md
  },
  // Focus: 2 px accent border plus a 3 px outer ring on web, so focus never depends on a thin colour change.
  focusedWrapper: {
    borderColor: palette.accent,
    borderWidth: 2,
    backgroundColor: palette.surfaceElevated,
    ...(Platform.OS === 'web'
      ? ({ outlineStyle: 'solid', outlineWidth: 3, outlineColor: palette.focusRing, outlineOffset: 2 } as object)
      : null)
  },
  errorWrapper: {
    borderColor: palette.dangerText,
    borderWidth: 2
  },
  leftIconSlot: {
    marginRight: Tokens.spacing.sm
  },
  rightIconSlot: {
    marginLeft: Tokens.spacing.sm
  },
  passwordToggle: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center'
  },
  eyeToggleText: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.accent
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: palette.textPrimary,
    fontSize: 16,
    paddingVertical: Tokens.spacing.sm
  },
  errorText: {
    fontSize: 14,
    lineHeight: 20,
    color: palette.dangerText,
    marginTop: 4,
    fontWeight: '600'
  },
  helperText: {
    fontSize: 14,
    lineHeight: 20,
    color: palette.textMuted,
    marginTop: 4
  }
});

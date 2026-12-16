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
import { Tokens } from '../../theme/tokens';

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
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.errorText}>⚠ {error}</Text>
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
    fontSize: Tokens.typography.caption.fontSize,
    fontWeight: '600',
    color: palette.textSecondary,
    marginBottom: Tokens.spacing.xs
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.surfaceBorderStrong,
    borderRadius: Tokens.radii.sm,
    minHeight: 48,
    paddingHorizontal: Tokens.spacing.md
  },
  focusedWrapper: {
    borderColor: palette.primary,
    backgroundColor: palette.surfaceElevated
  },
  errorWrapper: {
    borderColor: palette.alertRed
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
    fontSize: 13,
    fontWeight: '700',
    color: palette.textSecondary
  },
  input: {
    flex: 1,
    color: palette.textPrimary,
    fontSize: 16,
    paddingVertical: Tokens.spacing.sm
  },
  errorText: {
    fontSize: 11,
    color: palette.alertRed,
    marginTop: 4,
    fontWeight: '500'
  },
  helperText: {
    fontSize: 11,
    color: palette.textMuted,
    marginTop: 4
  }
});

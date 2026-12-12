import { useMemo } from 'react';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { useHotTheme } from '../../context/ThemeContext';
import React, { ReactNode, useEffect, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  RefreshControlProps,
  ScrollView,
  StyleProp,
  StyleSheet,
  ViewStyle
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tokens } from '../../theme/tokens';

export interface KeyboardSafeScrollProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  includeTopInset?: boolean;
  includeBottomInset?: boolean;
  refreshControl?: React.ReactElement<RefreshControlProps>;
}

export function KeyboardSafeScroll({
  children,
  style,
  contentContainerStyle,
  includeTopInset = false,
  includeBottomInset = true,
  refreshControl
}: KeyboardSafeScrollProps) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const insets = useSafeAreaInsets();
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height || 280);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const topPad = includeTopInset ? Math.max(insets.top + 8, 16) : 0;
  const baseBottom = includeBottomInset ? Math.max(insets.bottom + 24, 32) : 24;
  const bottomPad = keyboardHeight > 0 ? keyboardHeight + 48 : baseBottom;

  return (
    <KeyboardAvoidingView
      style={[styles.wrapper, style]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={[styles.scroll, style]}
        contentContainerStyle={[
          styles.content,
          topPad > 0 ? { paddingTop: topPad } : null,
          { paddingBottom: bottomPad },
          contentContainerStyle
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: palette.background
  },
  scroll: {
    flex: 1,
    backgroundColor: palette.background
  },
  content: {
    flexGrow: 1
  }
});

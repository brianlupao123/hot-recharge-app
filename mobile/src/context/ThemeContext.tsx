import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Tokens } from '../theme/tokens';
import { sunlightVendorTheme, type HotPalette } from '../theme/sunlightVendorTheme';
import { resolveMode, type Mode, type ThemePreference } from '../theme/resolveMode';

export type { ThemePreference };

const key = '@hot_recharge_theme';
const FOCUS_STYLE_ID = 'hot-focus-ring';

interface ThemeValue {
  mode: Mode;
  preference: ThemePreference;
  colors: HotPalette;
  toggle: () => void;
  setMode: (mode: Mode) => void;
  setPreference: (preference: ThemePreference) => void;
}

const Context = createContext<ThemeValue>({
  mode: 'dark', preference: 'dark', colors: Tokens.colors,
  toggle: () => undefined, setMode: () => undefined, setPreference: () => undefined
});

/** Web only: one 3 px focus ring for every keyboard-focusable element, in the accent colour of the active theme. */
function applyWebFocusRing(ring: string) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  let tag = document.getElementById(FOCUS_STYLE_ID) as HTMLStyleElement | null;
  if (!tag) {
    tag = document.createElement('style');
    tag.id = FOCUS_STYLE_ID;
    document.head.appendChild(tag);
  }
  tag.textContent =
    `[tabindex]:focus-visible,a:focus-visible,button:focus-visible{outline:3px solid ${ring} !important;outline-offset:2px !important;border-radius:6px}` +
    `input:focus-visible,textarea:focus-visible{outline:none !important}` +
    `@media (prefers-reduced-motion:reduce){*{scroll-behavior:auto !important;transition-duration:0.01ms !important;animation-duration:0.01ms !important}}`;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const deviceScheme = useColorScheme();
  // Existing installs keep the look they had; Match Device is opt in.
  const [preference, update] = useState<ThemePreference>('dark');

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(key).then(stored => {
      if (active && (stored === 'sunlight' || stored === 'system' || stored === 'dark')) update(stored);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const mode = resolveMode(preference, deviceScheme);
  const colors = mode === 'sunlight' ? sunlightVendorTheme : Tokens.colors;

  useEffect(() => { applyWebFocusRing(colors.focusRing); }, [colors.focusRing]);

  const value = useMemo<ThemeValue>(() => {
    const setPreference = (next: ThemePreference) => {
      update(next);
      void AsyncStorage.setItem(key, next).catch(() => undefined);
    };
    return {
      mode, preference, colors, setPreference,
      setMode: setPreference,
      toggle: () => setPreference(mode === 'dark' ? 'sunlight' : 'dark')
    };
  }, [mode, preference, colors]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useHotTheme() {
  return useContext(Context);
}

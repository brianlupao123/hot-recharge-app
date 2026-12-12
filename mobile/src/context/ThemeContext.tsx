import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Tokens } from '../theme/tokens';
import { sunlightVendorTheme, type HotPalette } from '../theme/sunlightVendorTheme';

type Mode = 'dark' | 'sunlight';
const key = '@hot_recharge_theme';
const Context = createContext<{ mode: Mode; colors: HotPalette; toggle: () => void; setMode: (mode: Mode) => void }>({
  mode: 'dark', colors: Tokens.colors, toggle: () => undefined, setMode: () => undefined
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, update] = useState<Mode>('dark');
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(key).then(stored => {
      if (active && stored === 'sunlight') update('sunlight');
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const setMode = (value: Mode) => {
    update(value);
    void AsyncStorage.setItem(key, value).catch(() => undefined);
  };
  return <Context.Provider value={{ mode, colors: mode === 'sunlight' ? sunlightVendorTheme : Tokens.colors,
    setMode, toggle: () => setMode(mode === 'dark' ? 'sunlight' : 'dark') }}>{children}</Context.Provider>;
}

export function useHotTheme() {
  return useContext(Context);
}

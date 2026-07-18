import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';

// User-selectable theme override (light/dark/system), persisted the same way
// as preferences-context.tsx's feed blocks — AsyncStorage, per-device. Falls
// back to the OS scheme when mode is 'system' or before the stored value has
// loaded, so there's never a flash of the wrong theme's absence.

export type ThemeMode = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'nons_theme_mode';

interface ThemeModeContextValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  colorScheme: 'light' | 'dark';
}

const ThemeModeContext = createContext<ThemeModeContextValue | undefined>(undefined);

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useSystemColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      if (cancelled || !raw) return;
      if (raw === 'light' || raw === 'dark' || raw === 'system') setModeState(raw);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  }, []);

  const colorScheme = mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;

  return <ThemeModeContext.Provider value={{ mode, setMode, colorScheme }}>{children}</ThemeModeContext.Provider>;
}

export function useThemeMode(): ThemeModeContextValue {
  const ctx = useContext(ThemeModeContext);
  if (!ctx) throw new Error('useThemeMode must be used within a ThemeModeProvider');
  return ctx;
}

import { designTokens, type SemanticPalette } from '@cash-journal/shared';
import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedThemeMode = 'light' | 'dark';

const THEME_PREF_KEY = 'pundi_theme_pref';

export interface ThemeFonts {
  sansRegular: string;
  sansMedium: string;
  sansSemiBold: string;
  sansBold: string;
  monoRegular: string;
  monoMedium: string;
  monoSemiBold: string;
}

export const DESIGN_FONTS: ThemeFonts = {
  sansRegular: 'IBMPlexSans_400Regular',
  sansMedium: 'IBMPlexSans_500Medium',
  sansSemiBold: 'IBMPlexSans_600SemiBold',
  sansBold: 'IBMPlexSans_700Bold',
  monoRegular: 'IBMPlexMono_400Regular',
  monoMedium: 'IBMPlexMono_500Medium',
  monoSemiBold: 'IBMPlexMono_600SemiBold',
};

interface ThemeContextValue {
  preference: ThemePreference;
  mode: ResolvedThemeMode;
  palette: SemanticPalette;
  fonts: ThemeFonts;
  setPreference: (next: ThemePreference) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  useEffect(() => {
    SecureStore.getItemAsync(THEME_PREF_KEY)
      .then((saved) => {
        if (saved === 'system' || saved === 'light' || saved === 'dark') {
          setPreferenceState(saved);
        }
      })
      .catch(() => {
        // Ignore storage read error; keep system default
      });
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    SecureStore.setItemAsync(THEME_PREF_KEY, next).catch(() => {
      // Ignore storage persistence failure in restricted contexts
    });
  }, []);

  const mode: ResolvedThemeMode =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  const toggleTheme = useCallback(() => {
    setPreference(mode === 'dark' ? 'light' : 'dark');
  }, [mode, setPreference]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      mode,
      palette: mode === 'dark' ? designTokens.dark : designTokens.light,
      fonts: DESIGN_FONTS,
      setPreference,
      toggleTheme,
    }),
    [preference, mode, setPreference, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}

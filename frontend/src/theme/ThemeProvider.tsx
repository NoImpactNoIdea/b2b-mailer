import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { DEFAULT_THEME, isTheme, THEMES, THEME_STORAGE_KEY, type Theme } from './themes';

interface ThemeContextValue {
  /** The currently active theme id. */
  theme: Theme;
  /** Pick a specific theme. Persists to localStorage. */
  setTheme: (t: Theme) => void;
  /** Cycle to the next theme in the registry. Useful for one-click toggles. */
  cycleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Determine the initial theme. Order:
 *   1. The persisted choice in localStorage, if it's still a valid theme.
 *   2. The OS-level `prefers-color-scheme: dark` preference.
 *   3. The brand default (light).
 *
 * The same ordering runs in the inline script in `index.html` BEFORE React
 * mounts, so the page already has the right `data-theme` on `<html>` when
 * we read it here. Reading instead of re-deciding avoids any flash.
 */
const readInitialTheme = (): Theme => {
  if (typeof document === 'undefined') return DEFAULT_THEME;
  const fromAttr = document.documentElement.dataset.theme;
  if (isTheme(fromAttr)) return fromAttr;

  if (typeof window !== 'undefined') {
    const stored = window.localStorage?.getItem(THEME_STORAGE_KEY);
    if (isTheme(stored)) return stored;
    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  }

  return DEFAULT_THEME;
};

const applyTheme = (t: Theme): void => {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = t;
  // Tells the browser which native control palette to use (form controls,
  // scrollbars). Plum still maps to "light" since it's a light-mode variant.
  document.documentElement.style.colorScheme = t === 'dark' ? 'dark' : 'light';
};

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [theme, setThemeState] = useState<Theme>(() => readInitialTheme());

  useEffect(() => {
    applyTheme(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Quota / disabled / private mode — theme is a UX nicety, not a hard requirement.
    }
  }, [theme]);

  const setTheme = useCallback((t: Theme) => setThemeState(t), []);

  const cycleTheme = useCallback(() => {
    setThemeState((current) => {
      const idx = THEMES.indexOf(current);
      return THEMES[(idx + 1) % THEMES.length] ?? DEFAULT_THEME;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme, cycleTheme }),
    [theme, setTheme, cycleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within <ThemeProvider>');
  return ctx;
};

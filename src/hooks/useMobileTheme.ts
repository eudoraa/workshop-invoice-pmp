import { useCallback, useEffect, useState } from 'react';

export type MobileThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'pmp_theme';

function loadInitialTheme(): MobileThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

export function useMobileTheme(isMobileActive: boolean) {
  const [theme, setTheme] = useState<MobileThemeMode>(() => loadInitialTheme());

  useEffect(() => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  // Keep mobile browser status-bar theme-color synchronized without affecting desktop
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    if (!isMobileActive) {
      meta.setAttribute('content', '#F4F6F9');
      return;
    }
    meta.setAttribute('content', theme === 'dark' ? '#0B1120' : '#F4F6F9');
  }, [isMobileActive, theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  return {
    theme,
    isDark: theme === 'dark',
    setTheme,
    toggleTheme,
  };
}

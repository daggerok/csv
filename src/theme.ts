/// <reference lib="esnext" />
// Theme modes of the top panel button: light -> dark -> system -> light (pattern theme-toggle, copy of accounts src/shared/theme). system ("Auto") follows matchMedia('(prefers-color-scheme: dark)') live and carries an "A" on the icon.
// The inline script in src/index.html repeats isDarkTheme(themeFromSettings(...)); theme.test.ts keeps both in step
export const THEME_MODES = ['light', 'dark', 'system'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
// the theme lives inside the settings record of main.tsx (key SETTINGS_KEY, field theme), like the other settings
export const SETTINGS_KEY = 'csvViewer_settings';
export const DEFAULT_THEME_MODE: ThemeMode = 'system';
export const DARK_QUERY = '(prefers-color-scheme: dark)';

export const isThemeMode = (v: unknown): v is ThemeMode => typeof v === 'string' && (THEME_MODES as readonly string[]).indexOf(v) >= 0;

export const nextThemeMode = (m: ThemeMode): ThemeMode => (m === 'light' ? 'dark' : m === 'dark' ? 'system' : 'light');

export const isDarkTheme = (m: ThemeMode, systemDark: boolean): boolean => (m === 'system' ? systemDark : m === 'dark');

// The icon is the theme in use (owner 2026-11-25 in accounts: "if I see some button it should represent what is enabled"):
// a sun for light, a moon for dark, and for system the one the system shows now with an "A" badge. The title says what a click does
export const themeIcon = (m: ThemeMode, systemDark: boolean): { icon: string; auto: boolean } =>
  m === 'system' ? { icon: systemDark ? '🌙' : '☀️', auto: true } : { icon: m === 'dark' ? '🌙' : '☀️', auto: false };

export const themeTitle = (m: ThemeMode, systemDark: boolean): string =>
  m === 'light'
    ? 'Light theme. Click: dark theme'
    : m === 'dark'
      ? 'Dark theme. Click: system theme'
      : `System theme, now ${systemDark ? 'dark' : 'light'}. Click: light theme`;

/** the theme of a parsed settings record; anything else (also the old default) is system */
export const themeFromSettings = (raw: unknown): ThemeMode => {
  const v = raw && typeof raw === 'object' ? (raw as { theme?: unknown }).theme : undefined;
  return isThemeMode(v) ? v : DEFAULT_THEME_MODE;
};

/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Rules of the theme button and the pre-paint script of index.html (expected values of the theme-modes plan, section 2.2).
// Run with `bun test src/theme.test.ts` (the repo's `npm test` is only the build)
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_THEME_MODE, SETTINGS_KEY, isDarkTheme, isThemeMode, nextThemeMode, themeFromSettings, themeIcon, themeTitle } from './theme';

describe('theme', () => {
  test('cycles light -> dark -> system -> light', () => {
    expect(['light', 'dark', 'system'].map((m) => nextThemeMode(m as 'light'))).toEqual(['dark', 'system', 'light']);
  });
  test('dark only for dark, or system when the OS is dark', () => {
    expect([isDarkTheme('light', true), isDarkTheme('dark', false), isDarkTheme('system', true), isDarkTheme('system', false)]).toEqual([false, true, true, false]);
  });
  test('icon shows the theme in use, system shows the current one with A', () => {
    expect(themeIcon('light', true)).toEqual({ icon: '☀️', auto: false });
    expect(themeIcon('dark', false)).toEqual({ icon: '🌙', auto: false });
    expect(themeIcon('system', true)).toEqual({ icon: '🌙', auto: true });
    expect(themeIcon('system', false)).toEqual({ icon: '☀️', auto: true });
  });
  test('title names the mode in use and what a click does', () => {
    expect(themeTitle('light', false)).toBe('Light theme. Click: dark theme');
    expect(themeTitle('dark', false)).toBe('Dark theme. Click: system theme');
    expect(themeTitle('system', true)).toBe('System theme, now dark. Click: light theme');
    expect(themeTitle('system', false)).toBe('System theme, now light. Click: light theme');
  });
  test('settings record: old light and dark kept, anything else is system', () => {
    expect(DEFAULT_THEME_MODE).toBe('system');
    expect([themeFromSettings({ theme: 'light' }), themeFromSettings({ theme: 'dark' }), themeFromSettings({ theme: 'system' })]).toEqual(['light', 'dark', 'system']);
    expect([themeFromSettings({}), themeFromSettings(null), themeFromSettings('x'), themeFromSettings({ theme: 'auto' }), themeFromSettings({ theme: true })]).toEqual(['system', 'system', 'system', 'system', 'system']);
    expect(['light', 'dark', 'system', 'auto', null].map(isThemeMode)).toEqual([true, true, true, false, false]);
  });
});

const html = readFileSync(join(__dirname, 'index.html'), 'utf8');
const code = html.match(/<script id="theme-boot">([\s\S]*?)<\/script>/)![1]!;
const main = readFileSync(join(__dirname, 'main.tsx'), 'utf8');

test('pre-paint script = module for every stored record and OS setting', () => {
  let n = 0;
  for (const stored of [null, '{"theme":"light"}', '{"theme":"dark"}', '{"theme":"system"}', '{"theme":"junk"}', '{}', 'not json', '{"theme":true}']) {
    for (const sys of [false, true]) {
      const classes = new Set<string>();
      const dataset: Record<string, string> = {};
      const style: Record<string, string> = {};
      const store = { getItem: (k: string) => (k === SETTINGS_KEY ? stored : null) };
      const doc = { documentElement: { classList: { toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)) }, style, dataset } };
      new Function('localStorage', 'window', 'document', code)(store, { matchMedia: () => ({ matches: sys }) }, doc);
      let parsed: unknown = null;
      try { parsed = JSON.parse(stored ?? 'null'); } catch { parsed = null; }
      const mode = themeFromSettings(parsed);
      const dark = isDarkTheme(mode, sys);
      expect(classes.has('dark')).toBe(dark);
      expect(dataset.themeMode).toBe(mode);
      expect(style.backgroundColor).toBe(dark ? '#0f172a' : '#f8fafc');
      n++;
    }
  }
  expect(n).toBe(16);
});

test('a storage or matchMedia that throws leaves system', () => {
  const dataset: Record<string, string> = {};
  const doc = { documentElement: { classList: { toggle() {} }, style: {}, dataset } };
  new Function('localStorage', 'window', 'document', code)({ getItem: () => { throw new Error('blocked'); } }, { matchMedia: () => { throw new Error('none'); } }, doc);
  expect(dataset.themeMode).toBe('system');
});

test('the settings key is the one main.tsx stores (a version bump would break the pre-paint)', () => {
  expect(SETTINGS_KEY).toBe('csvViewer_settings');
  expect(main).toContain('const LOCALSTORAGE_SETTINGS_KEY = SETTINGS_KEY;');
  expect(code).toContain("'csvViewer_settings'");
});

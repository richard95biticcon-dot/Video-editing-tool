import { createContext, use, useCallback, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { STORAGE_KEYS, storage, useStoredState } from './storage.ts';

/**
 * Theme: "system" by default, with a member override ("light" / "dark").
 * The preference lives in storage (so the first paint is right, see /theme-init.js) and is mirrored
 * to the member's settings by the app (src/app/ThemeAccountSync.tsx), which makes it follow them
 * across devices. Components never branch on the theme: the colour tokens switch by themselves.
 */

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

interface ThemeContextValue {
  /** What the member chose. */
  preference: ThemePreference;
  /** What is on screen right now. */
  resolved: ResolvedTheme;
  setPreference: (preference: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const DARK_QUERY = '(prefers-color-scheme: dark)';

function subscribeToSystem(listener: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

function systemPrefersDark(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches;
}

function isPreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

/** Applies a resolved theme to <html> and keeps the browser chrome colour in step. */
export function applyTheme(resolved: ResolvedTheme): void {
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;
  const canvas = getComputedStyle(root).getPropertyValue('--canvas').trim();
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta && canvas) meta.content = canvas;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useStoredState<ThemePreference>(STORAGE_KEYS.theme, 'system');
  const preference = isPreference(stored) ? stored : 'system';
  const systemDark = useSyncExternalStore(subscribeToSystem, systemPrefersDark, () => false);
  const resolved: ResolvedTheme = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;

  useEffect(() => {
    applyTheme(resolved);
  }, [resolved]);

  const setPreference = useCallback((next: ThemePreference) => setStored(next), [setStored]);

  const value = useMemo(() => ({ preference, resolved, setPreference }), [preference, resolved, setPreference]);
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme(): ThemeContextValue {
  const context = use(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside <ThemeProvider>');
  return context;
}

/** The stored preference, for code that runs outside React. */
export function readThemePreference(): ThemePreference {
  const value = storage.get<unknown>(STORAGE_KEYS.theme, 'system');
  return isPreference(value) ? value : 'system';
}

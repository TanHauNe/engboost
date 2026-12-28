export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'engboost_theme_mode';

type ThemeListener = (snapshot: ThemeSnapshot) => void;

export interface ThemeSnapshot {
  mode: ThemeMode;
  resolved: ResolvedTheme;
}

const listeners = new Set<ThemeListener>();
let mediaQuery: MediaQueryList | null = null;
let initialized = false;
let currentMode: ThemeMode = 'system';

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  return mode === 'system' ? getSystemTheme() : mode;
}

function readStoredThemeMode(): ThemeMode {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeMode(stored)) return stored;
  } catch (err) {
    console.warn('Could not read theme mode from localStorage:', err);
  }
  return 'system';
}

function applyResolvedThemeToDom(mode: ThemeMode, resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  root.dataset.themeMode = mode;
  root.dataset.theme = resolved;

  const themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.content = resolved === 'dark' ? '#0b0d13' : '#4f46e5';
  }
}

function notifyListeners(): void {
  const snapshot: ThemeSnapshot = {
    mode: currentMode,
    resolved: resolveTheme(currentMode)
  };
  applyResolvedThemeToDom(snapshot.mode, snapshot.resolved);
  listeners.forEach((fn) => fn(snapshot));
}

function ensureThemeInitialized(): void {
  if (initialized) return;
  initialized = true;
  currentMode = readStoredThemeMode();
  applyResolvedThemeToDom(currentMode, resolveTheme(currentMode));

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = (): void => {
      if (currentMode === 'system') {
        notifyListeners();
      }
    };
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', onSystemChange);
    }
  }
}

export function setThemeMode(mode: ThemeMode): ThemeSnapshot {
  ensureThemeInitialized();
  currentMode = mode;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch (err) {
    console.warn('Could not persist theme mode:', err);
  }
  notifyListeners();
  return {
    mode: currentMode,
    resolved: resolveTheme(currentMode)
  };
}

export function cycleThemeMode(): ThemeSnapshot {
  ensureThemeInitialized();
  const order: ThemeMode[] = ['light', 'dark', 'system'];
  const next = order[(order.indexOf(currentMode) + 1) % order.length];
  return setThemeMode(next);
}

/**
 * Sync legacy AppState `darkMode` boolean only when user has no explicit mode chosen yet.
 */
export function syncLegacyDarkModeIfUnset(darkMode: boolean): void {
  ensureThemeInitialized();
  try {
    if (localStorage.getItem(THEME_STORAGE_KEY) !== null) return;
  } catch (err) {
    console.warn('Could not inspect theme storage key:', err);
  }
  if (darkMode && currentMode === 'system') {
    setThemeMode('dark');
  }
}

/**
 * Framework-agnostic `useTheme` hook returning live state, setter, cycler, and subscription helper.
 */
export function useTheme() {
  ensureThemeInitialized();
  return {
    get mode(): ThemeMode {
      return currentMode;
    },
    get resolved(): ResolvedTheme {
      return resolveTheme(currentMode);
    },
    setMode: setThemeMode,
    cycleMode: cycleThemeMode,
    subscribe: (listener: ThemeListener): (() => void) => {
      listeners.add(listener);
      listener({ mode: currentMode, resolved: resolveTheme(currentMode) });
      return () => {
        listeners.delete(listener);
      };
    }
  };
}

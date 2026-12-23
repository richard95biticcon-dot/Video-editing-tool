/**
 * Where is this build running? One codebase serves four containers:
 *
 *   web        a normal browser tab
 *   pwa        installed to the home screen / dock (display-mode: standalone)
 *   electron   the desktop shell (apps/desktop)
 *   capacitor  the iOS / Android shell (apps/mobile)
 *
 * The native shells talk to the API with a bearer token instead of cookies and may point at a
 * different origin, see src/lib/api.ts.
 */

export type Platform = 'web' | 'pwa' | 'electron' | 'capacitor';
export type OperatingSystem = 'ios' | 'android' | 'macos' | 'windows' | 'linux' | 'unknown';

/** Bridge exposed by the Electron preload script (apps/desktop). Every field is optional. */
export interface GuildDesktopBridge {
  /** Origin of the API the desktop shell wants the app to use, e.g. "http://127.0.0.1:48211". */
  apiUrl?: string;
  /** Desktop app version, for the about screen. */
  version?: string;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
}

declare global {
  interface Window {
    guildDesktop?: GuildDesktopBridge;
    Capacitor?: CapacitorGlobal;
    /** Runtime override of the API origin, set by a shell before the bundle loads. */
    __GUILD_API_URL__?: string;
  }
  interface Navigator {
    /** iOS Safari: true when launched from the home screen. */
    standalone?: boolean;
  }
}

function userAgent(): string {
  return typeof navigator === 'undefined' ? '' : navigator.userAgent;
}

export function isCapacitor(): boolean {
  if (typeof window === 'undefined') return false;
  return window.Capacitor?.isNativePlatform?.() === true;
}

export function isElectron(): boolean {
  if (typeof window === 'undefined') return false;
  return window.guildDesktop !== undefined || /\bElectron\//.test(userAgent());
}

export function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  if (navigator.standalone === true) return true;
  if (typeof window.matchMedia !== 'function') return false;
  return ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some(
    (mode) => window.matchMedia(`(display-mode: ${mode})`).matches,
  );
}

export function detectPlatform(): Platform {
  if (isCapacitor()) return 'capacitor';
  if (isElectron()) return 'electron';
  if (isStandaloneDisplay()) return 'pwa';
  return 'web';
}

/** Electron or Capacitor: no browser chrome, bearer-token auth, possibly a remote API origin. */
export function isNativeShell(): boolean {
  return isCapacitor() || isElectron();
}

export function detectOS(): OperatingSystem {
  const capacitorPlatform = typeof window === 'undefined' ? undefined : window.Capacitor?.getPlatform?.();
  if (capacitorPlatform === 'ios' || capacitorPlatform === 'android') return capacitorPlatform;
  const ua = userAgent();
  if (/android/i.test(ua)) return 'android';
  // iPadOS reports itself as a Mac; the touch points give it away.
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/macintosh|mac os x/i.test(ua)) return 'macos';
  if (/windows/i.test(ua)) return 'windows';
  if (/linux/i.test(ua)) return 'linux';
  return 'unknown';
}

export interface PlatformInfo {
  platform: Platform;
  os: OperatingSystem;
  isNativeShell: boolean;
  /** Installed PWA or a native shell: there is no browser address bar or back button. */
  isStandalone: boolean;
  /** Primary input is touch. */
  isTouch: boolean;
}

export function getPlatformInfo(): PlatformInfo {
  const platform = detectPlatform();
  const isTouch =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  return {
    platform,
    os: detectOS(),
    isNativeShell: platform === 'electron' || platform === 'capacitor',
    isStandalone: platform !== 'web',
    isTouch,
  };
}

/** The modifier key to show in keyboard hints. */
export function modifierKeyLabel(): string {
  const os = detectOS();
  return os === 'macos' || os === 'ios' ? '⌘' : 'Ctrl';
}

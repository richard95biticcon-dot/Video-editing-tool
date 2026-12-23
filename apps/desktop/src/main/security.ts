/**
 * Where the app's windows may go. No Electron imports: the rules are plain functions with unit tests, and
 * main.ts applies them to every web contents.
 *
 * A window stays on the product: the bundled app (app://guild), the shell's own pages (app://shell), or the
 * hosted community the member connected to. Any other link opens in the system browser, where the member has
 * their own password manager and address bar. Everything that is neither is refused.
 */

export const APP_SCHEME = 'app';
/** The bundled web app, served by the local server through the app:// protocol. */
export const APP_ORIGIN = 'app://guild';
/** The shell's own pages: the connection window and the "cannot connect" screen. */
export const SHELL_ORIGIN = 'app://shell';

/** Like URL.origin, but also meaningful for the app:// scheme. Null for unparseable input. */
export function originOf(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!parsed.host) return null;
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return null;
  }
}

export type NavigationDecision = 'allow' | 'external' | 'deny';

/** Links that may be handed to the operating system. Never file:, javascript:, or custom app schemes. */
export function isExternalUrl(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return protocol === 'https:' || protocol === 'http:' || protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function decideNavigation(targetUrl: string, allowedOrigins: readonly string[]): NavigationDecision {
  const origin = originOf(targetUrl);
  if (origin !== null && allowedOrigins.includes(origin)) return 'allow';
  return isExternalUrl(targetUrl) ? 'external' : 'deny';
}

/**
 * Permissions a page may be granted. Everything else (camera, microphone, location, MIDI, ...) is refused.
 * `notifications` backs the member's opt-in "System notifications" switch: the page still shows nothing until
 * the member turns that on in their notification preferences.
 */
const GRANTED_PERMISSIONS = new Set(['clipboard-sanitized-write', 'fullscreen', 'notifications']);

export function isPermissionGranted(permission: string, requestingUrl: string, allowedOrigins: readonly string[]): boolean {
  const origin = originOf(requestingUrl);
  return origin !== null && allowedOrigins.includes(origin) && GRANTED_PERMISSIONS.has(permission);
}

/** In-app paths the menu may navigate to: absolute, same-site, no scheme tricks. */
export function isAppPath(path: string): boolean {
  return /^\/(?!\/)[^\\]*$/.test(path);
}

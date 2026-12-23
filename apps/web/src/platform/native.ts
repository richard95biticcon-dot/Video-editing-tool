import { getApiBase } from '@/lib/api.ts';

/**
 * Set-up for the iOS / Android shell (apps/mobile, Capacitor). Loaded only inside that shell, so the
 * Capacitor packages never reach a browser.
 *
 * - System bars: the status bar's icons follow the app theme (dark icons on the light theme and the reverse).
 *   The web view draws edge to edge (`viewport-fit=cover` in index.html); the layout keeps clear of the notch,
 *   the status bar and the home indicator through the `--safe-*` variables in src/styles/tokens.css.
 * - Android back button: closes the open dialog or menu first, then goes back in the app's history, and at the
 *   first screen sends the app to the background, as Android apps do.
 * - Links that open the app (`https://<your server>/learn/...` or a custom scheme) land on the same in-app route.
 */

/** Overlays of the UI kit that Escape closes: dialogs, sheets and menus. */
const OVERLAY_SELECTOR = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

export type BackAction = 'close-overlay' | 'history-back' | 'leave-app';

/** Decides what the hardware back button does, and does the first two itself. */
export function handleBackButton(canGoBack: boolean, doc: Document = document, win: Window = window): BackAction {
  const overlays = doc.querySelectorAll<HTMLElement>(OVERLAY_SELECTOR);
  const top = overlays[overlays.length - 1];
  if (top) {
    // The kit's overlays close on Escape; send it from where focus is (they trap focus), or from the overlay.
    const active = doc.activeElement;
    const target = active instanceof HTMLElement && top.contains(active) ? active : top;
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    return 'close-overlay';
  }
  if (canGoBack) {
    win.history.back();
    return 'history-back';
  }
  return 'leave-app';
}

/**
 * The in-app path for a link that opened the app, or null when the link is not ours.
 * `https://guild.example.com/learn/offers?x=1` -> `/learn/offers?x=1` (only for the server this build talks to);
 * `marketersguild://learn/offers` -> `/learn/offers`.
 */
export function pathFromAppUrl(link: string, apiBase: string): string | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  let path: string;
  if (url.protocol === 'http:' || url.protocol === 'https:') {
    let api: URL;
    try {
      api = new URL(apiBase);
    } catch {
      return null;
    }
    if (url.host !== api.host) return null;
    path = url.pathname;
  } else {
    // Custom scheme: the "host" is the first path segment.
    path = `/${url.host}${url.pathname}`.replace(/\/{2,}/g, '/');
  }
  if (!path.startsWith('/') || path.startsWith('/api/') || path === '/api') return null;
  return path + url.search + url.hash;
}

/** Client-side navigation from outside React: the router listens for history changes. */
export function navigateInApp(path: string, win: Window = window): void {
  win.history.pushState(null, '', path);
  win.dispatchEvent(new PopStateEvent('popstate', { state: null }));
}

export async function initNativeShell(): Promise<void> {
  const [{ App }, { SystemBars, SystemBarsStyle }] = await Promise.all([import('@capacitor/app'), import('@capacitor/core')]);

  // --- system bars follow the app theme (set on <html data-theme> before first paint, changed in settings) ---
  const root = document.documentElement;
  const applyTheme = (): void => {
    // "Dark" means light icons for a dark background.
    const style = root.dataset.theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
    SystemBars.setStyle({ style }).catch(() => undefined);
  };
  applyTheme();
  new MutationObserver(applyTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  // --- Android back button ---
  await App.addListener('backButton', ({ canGoBack }) => {
    if (handleBackButton(canGoBack) === 'leave-app') App.minimizeApp().catch(() => undefined);
  });

  // --- links that open the app ---
  await App.addListener('appUrlOpen', ({ url }) => {
    const path = pathFromAppUrl(url, getApiBase());
    if (path) navigateInApp(path);
  });
}

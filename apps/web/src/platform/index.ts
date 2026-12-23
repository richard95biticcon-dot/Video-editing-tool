import { getPlatformInfo } from '@/lib/platform.ts';
import { captureInstallPrompt } from './install.ts';
import { startOfflineSession } from './offline-session.ts';
import { allowOfflineReads, retireServiceWorkers, serviceWorkerSupported, startServiceWorker } from './service-worker.ts';

/**
 * Called once from main.tsx before React renders. Everything that depends on where the app runs starts here:
 *
 *   every container   <html data-platform="web | pwa | electron | capacitor" data-os="ios | android | macos | ...">
 *   browser, PWA      the install offer (InstallPrompt), the service worker in production builds (offline shell,
 *                     lessons kept for offline reading, safe updates), opening the app without a connection
 *   Capacitor         system bars, the Android back button, links that open the app (native.ts)
 *   Electron          nothing here: the shell's preload script provides window.guildDesktop (desktop.ts)
 *
 * It never throws: a platform feature that cannot start must not keep the app from starting.
 */
export function initPlatform(): void {
  const info = getPlatformInfo();
  const root = document.documentElement;
  root.dataset.platform = info.platform;
  root.dataset.os = info.os;

  try {
    captureInstallPrompt();

    if (info.platform === 'capacitor') {
      void import('./native.ts').then((native) => native.initNativeShell()).catch(() => undefined);
    }

    // The desktop app either runs its own server or shows its own "cannot connect" screen.
    if (info.platform !== 'electron') startOfflineSession();

    if (serviceWorkerSupported()) {
      if (import.meta.env.PROD && !info.isNativeShell) {
        // Before the first query exists: lesson and library reads must reach the worker even when the browser says "offline".
        allowOfflineReads();
        const start = (): void => void startServiceWorker().catch(() => undefined);
        // After the page has loaded, so installing the worker never competes with the first render.
        if (document.readyState === 'complete') start();
        else window.addEventListener('load', start, { once: true });
      } else {
        void retireServiceWorkers();
      }
    }
  } catch {
    // See above: start the app regardless.
  }
}

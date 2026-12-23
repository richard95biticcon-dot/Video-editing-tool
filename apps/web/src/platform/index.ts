import { getPlatformInfo } from '@/lib/platform.ts';
import { captureInstallPrompt } from './install.ts';

/**
 * Called once from main.tsx before React renders.
 * Tags <html> with the container the app runs in, so CSS and components can adapt:
 *   data-platform="web | pwa | electron | capacitor"   data-os="ios | android | macos | windows | linux | unknown"
 * and starts listening for the browser's install offer (see InstallPrompt).
 */
export function initPlatform(): void {
  const info = getPlatformInfo();
  const root = document.documentElement;
  root.dataset.platform = info.platform;
  root.dataset.os = info.os;
  captureInstallPrompt();
}

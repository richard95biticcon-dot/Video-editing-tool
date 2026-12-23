import { contextBridge, ipcRenderer } from 'electron';
import { type DesktopBridge, IPC } from '../shell/bridge.ts';

/**
 * Preload script of the main window: the only bridge between the page and the shell. It runs sandboxed, next
 * to a page that may come from a hosted server, so it exposes a handful of facts and at most three one-way requests,
 * never `ipcRenderer` itself and nothing that takes a path, a URL or code from the page.
 */

const ARGUMENT = '--guild-shell=';

interface ShellInfo {
  version?: string;
  mode?: 'standalone' | 'hosted';
  serverUrl?: string | null;
  connectionSettings?: boolean;
}

function readInfo(): ShellInfo {
  const argument = process.argv.find((value) => value.startsWith(ARGUMENT));
  if (!argument) return {};
  try {
    return JSON.parse(decodeURIComponent(argument.slice(ARGUMENT.length))) as ShellInfo;
  } catch {
    return {};
  }
}

const info = readInfo();

const bridge: DesktopBridge = {
  version: info.version ?? '',
  platform: process.platform,
  mode: info.mode === 'hosted' ? 'hosted' : 'standalone',
  ...(info.serverUrl ? { serverUrl: info.serverUrl } : {}),
  // Absent when there is nothing to change (the app was built for one community): pages hide their button then.
  ...(info.connectionSettings === false ? {} : { openConnectionSettings: () => ipcRenderer.send(IPC.openConnection) }),
  retry: () => ipcRenderer.send(IPC.retry),
};
contextBridge.exposeInMainWorld('guildDesktop', bridge);

// Menu > Go: client-side navigation. The web app's router follows history changes, so no reload is needed.
ipcRenderer.on(IPC.navigate, (_event, path: unknown) => {
  if (typeof path !== 'string' || !/^\/(?!\/)/.test(path)) return;
  window.history.pushState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
});

import { join } from 'node:path';
import { BrowserWindow, Menu, type MenuItemConstructorOptions, clipboard, nativeTheme, screen, shell } from 'electron';
import { BRAND } from '@guild/shared/brand';
import type { SettingsStore } from './settings.ts';
import { isExternalUrl } from './security.ts';
import { MIN_SIZE, restoreBounds } from './window-state.ts';

/** Canvas colours of the web app's two themes: the window shows one of them before the first paint. */
const CANVAS = { light: '#faf8f4', dark: '#0f0e17' } as const;

/** What the preload script tells the web app about the shell (read from `process.argv` in the renderer). */
export interface ShellInfo {
  version: string;
  mode: 'standalone' | 'hosted';
  serverUrl: string | null;
  /** False in a build that belongs to one community: the page is then given no way to open the connection window. */
  connectionSettings: boolean;
}

export const SHELL_INFO_ARGUMENT = '--guild-shell=';

export interface MainWindowOptions {
  settings: SettingsStore;
  /** Folder of the compiled shell (dist): preload scripts and the window icon. */
  distDir: string;
  info: ShellInfo;
  devTools: boolean;
}

export function backgroundColor(): string {
  return nativeTheme.shouldUseDarkColors ? CANVAS.dark : CANVAS.light;
}

/**
 * The window the product lives in. Hardened the way Electron recommends for content that is, or could be,
 * remote: an isolated, sandboxed renderer without Node, a preload script as the only bridge, no <webview>.
 * Where it may navigate is enforced for every web contents in main.ts.
 */
export function createMainWindow(options: MainWindowOptions): BrowserWindow {
  const { settings } = options;
  const saved = settings.get().window;
  const bounds = restoreBounds(saved, [screen.getPrimaryDisplay(), ...screen.getAllDisplays()].map((display) => display.workArea));

  const window = new BrowserWindow({
    ...bounds,
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    show: false,
    title: BRAND.name,
    backgroundColor: backgroundColor(),
    icon: process.platform === 'darwin' ? undefined : join(options.distDir, 'icon.png'),
    autoHideMenuBar: false,
    webPreferences: {
      preload: join(options.distDir, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: true,
      devTools: options.devTools,
      additionalArguments: [SHELL_INFO_ARGUMENT + encodeURIComponent(JSON.stringify(options.info))],
    },
  });

  window.once('ready-to-show', () => {
    if (saved?.maximized) window.maximize();
    window.show();
  });

  // --- remember size and position ---
  let timer: NodeJS.Timeout | undefined;
  const save = (): void => {
    if (window.isDestroyed() || window.isMinimized() || window.isFullScreen()) return;
    const normal = window.getNormalBounds();
    settings.update({ window: { width: normal.width, height: normal.height, x: normal.x, y: normal.y, maximized: window.isMaximized() } });
  };
  const saveSoon = (): void => {
    clearTimeout(timer);
    timer = setTimeout(save, 400);
  };
  window.on('resize', saveSoon);
  window.on('move', saveSoon);
  window.on('maximize', saveSoon);
  window.on('unmaximize', saveSoon);
  window.on('close', () => {
    clearTimeout(timer);
    save();
  });

  // The web app sets document.title per page ("Library · <name>"); keep it as the window title.
  window.on('page-title-updated', (event, title) => {
    if (!title.trim()) event.preventDefault();
  });

  installContextMenu(window);
  return window;
}

/** Electron has no context menu of its own: provide the one people expect in a text-heavy app. */
function installContextMenu(window: BrowserWindow): void {
  window.webContents.on('context-menu', (_event, params) => {
    const template: MenuItemConstructorOptions[] = [];

    if (params.misspelledWord) {
      for (const suggestion of params.dictionarySuggestions.slice(0, 5)) {
        template.push({ label: suggestion, click: () => window.webContents.replaceMisspelling(suggestion) });
      }
      if (params.dictionarySuggestions.length > 0) template.push({ type: 'separator' });
    }
    if (params.linkURL && isExternalUrl(params.linkURL)) {
      template.push(
        { label: 'Open Link in Browser', click: () => void shell.openExternal(params.linkURL) },
        { label: 'Copy Link Address', click: () => clipboard.writeText(params.linkURL) },
        { type: 'separator' },
      );
    }
    if (params.isEditable) {
      template.push(
        { role: 'undo', enabled: params.editFlags.canUndo },
        { role: 'redo', enabled: params.editFlags.canRedo },
        { type: 'separator' },
        { role: 'cut', enabled: params.editFlags.canCut },
        { role: 'copy', enabled: params.editFlags.canCopy },
        { role: 'paste', enabled: params.editFlags.canPaste },
        { role: 'selectAll', enabled: params.editFlags.canSelectAll },
      );
    } else if (params.selectionText.trim()) {
      template.push({ role: 'copy' }, { role: 'selectAll' });
    }

    while (template.at(-1)?.type === 'separator') template.pop();
    if (template.length > 0) Menu.buildFromTemplate(template).popup({ window });
  });
}

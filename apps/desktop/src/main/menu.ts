import { Menu, type MenuItemConstructorOptions, app, shell } from 'electron';
import { BRAND } from '@guild/shared/brand';

export interface MenuActions {
  /** Navigate the main window to an in-app path. */
  go(path: string): void;
  goBack(): void;
  goForward(): void;
  /** null in a build that belongs to one community: the menu then has no "Connection…" item. */
  openConnection: (() => void) | null;
  /** Folder with the database (standalone mode) and the logs. */
  dataDir: string;
  logsDir: string;
  standalone: boolean;
  devTools: boolean;
}

/** The application menu: the standard roles every desktop app has, plus the product's own places. */
export function buildMenu(actions: MenuActions): Menu {
  const isMac = process.platform === 'darwin';
  const { openConnection } = actions;
  const connection: MenuItemConstructorOptions[] = openConnection
    ? [{ label: 'Connection…', accelerator: 'CmdOrCtrl+,', click: () => openConnection() }, { type: 'separator' }]
    : [];

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { type: 'separator' },
              ...connection,
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          } satisfies MenuItemConstructorOptions,
        ]
      : []),
    {
      label: '&File',
      submenu: [
        ...(isMac ? [] : connection),
        ...(actions.standalone ? [{ label: 'Show Data Folder', click: () => void shell.openPath(actions.dataDir) }] : []),
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    {
      label: '&Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        ...(isMac ? [{ role: 'pasteAndMatchStyle' } as const] : []),
        { role: 'selectAll' },
      ],
    },
    {
      label: '&View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        ...(actions.devTools ? [{ type: 'separator' } as const, { role: 'toggleDevTools' } as const] : []),
      ],
    },
    {
      label: '&Go',
      submenu: [
        { label: 'Back', accelerator: isMac ? 'Cmd+[' : 'Alt+Left', click: () => actions.goBack() },
        { label: 'Forward', accelerator: isMac ? 'Cmd+]' : 'Alt+Right', click: () => actions.goForward() },
        { type: 'separator' },
        { label: 'Home', accelerator: 'CmdOrCtrl+1', click: () => actions.go('/home') },
        { label: 'Library', accelerator: 'CmdOrCtrl+2', click: () => actions.go('/learn') },
        { label: 'Community', accelerator: 'CmdOrCtrl+3', click: () => actions.go('/community') },
        { label: 'AI Coach', accelerator: 'CmdOrCtrl+4', click: () => actions.go('/coach') },
        { type: 'separator' },
        { label: 'Search', accelerator: 'CmdOrCtrl+K', click: () => actions.go('/search') },
        { label: 'Settings', click: () => actions.go('/settings') },
      ],
    },
    {
      role: 'windowMenu',
    },
    {
      role: 'help',
      submenu: [
        { label: 'Show Logs', click: () => void shell.openPath(actions.logsDir) },
        ...(isMac ? [] : [{ type: 'separator' } as const, { label: `About ${BRAND.name}`, click: () => app.showAboutPanel() }]),
      ],
    },
  ];
  return Menu.buildFromTemplate(template);
}

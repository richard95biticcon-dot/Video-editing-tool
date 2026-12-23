import { join } from 'node:path';
import { BrowserWindow, type IpcMainEvent, type IpcMainInvokeEvent, Menu, app, ipcMain, nativeTheme, net, session, shell } from 'electron';
import { BRAND } from '@guild/shared/brand';
import { type ConnectChoice, type ConnectResult, type ConnectState, IPC } from '../shell/bridge.ts';
import { checkServer, normalizeServerUrl } from './connection.ts';
import { BUILD, canChangeConnection, hasLocalServer, isConnectionAllowed, startupConnection } from './edition.ts';
import { type LocalServer, startLocalServer } from './local-server.ts';
import { type FileLog, openLog } from './log.ts';
import { buildMenu } from './menu.ts';
import { resolveResources } from './paths.ts';
import { handleAppProtocol, registerAppScheme } from './protocol.ts';
import { APP_ORIGIN, SHELL_ORIGIN, decideNavigation, isAppPath, isExternalUrl, isPermissionGranted, originOf } from './security.ts';
import { type Connection, SettingsStore } from './settings.ts';
import { backgroundColor, createMainWindow } from './window.ts';

/**
 * The desktop app's main process.
 *
 *   hosted       shows a community's server in a hardened window. This is all the community edition does: the
 *                edition members install. It asks for the community's address on first run, or is built for one
 *                community and opens it directly (edition.ts).
 *   standalone   local edition only: starts the product's server inside this process (local-server.ts) and shows
 *                it through the app:// protocol (protocol.ts). The whole product on the owner's computer.
 *
 * Where a choice exists it is made in the connection window (first run) and can be changed from the menu.
 * Command-line switches, for managed installs and tests, override it for one run without storing anything:
 *   --server-url=<address>          connect to that community
 *   --standalone                    use this computer (local edition only; ignored otherwise)
 *   --user-data-dir=<folder>        keep settings, the database and the browser profile there (a Chromium switch)
 */

const distDir = import.meta.dirname;
const appDir = join(distDir, '..');

// One name for the window title, the menus, the dock and the user data folder.
app.setName(BRAND.name);
if (!app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', join(app.getPath('appData'), BRAND.name));
// Every renderer is sandboxed, whatever a window asks for. (Skipped only when Chromium's OS sandbox was switched
// off on the command line, as it must be when running as root in a container: the two cannot be combined.
// The windows still get sandboxed preloads and no Node.)
if (!app.commandLine.hasSwitch('no-sandbox')) app.enableSandbox();
if (process.env.GUILD_DESKTOP_DISABLE_GPU === '1') app.disableHardwareAcceleration();
registerAppScheme();

const userData = app.getPath('userData');
const dataDir = join(userData, 'data');
const logsDir = join(userData, 'logs');
const devTools = !app.isPackaged || process.env.GUILD_DESKTOP_DEVTOOLS === '1';

let log: FileLog;
let serverLog: FileLog;
let settings: SettingsStore;
let connection: Connection | null = null;
let localServer: LocalServer | null = null;
let startingServer: Promise<LocalServer> | null = null;
let mainWindow: BrowserWindow | null = null;
let connectWindow: BrowserWindow | null = null;
let quitting = false;

/** Origins the windows may show right now. */
function allowedOrigins(): string[] {
  if (!connection) return [SHELL_ORIGIN];
  return [SHELL_ORIGIN, connection.mode === 'standalone' ? APP_ORIGIN : connection.serverUrl];
}

function productOrigin(): string | null {
  if (!connection) return null;
  return connection.mode === 'standalone' ? APP_ORIGIN : connection.serverUrl;
}

// ---------------------------------------------------------------------------------------------------------
// The product window
// ---------------------------------------------------------------------------------------------------------

function errorPage(kind: 'standalone' | 'hosted', detail: string): string {
  const params = new URLSearchParams({ kind, detail });
  if (connection?.mode === 'hosted') params.set('target', new URL(connection.serverUrl).host);
  return `${SHELL_ORIGIN}/error.html?${params.toString()}`;
}

async function ensureLocalServer(): Promise<LocalServer> {
  if (!hasLocalServer(BUILD)) throw new Error('This app connects to a community. It has no server of its own.');
  if (localServer) return localServer;
  startingServer ??= startLocalServer({
    resources: resolveResources({ packaged: app.isPackaged, resourcesPath: process.resourcesPath, appDir, env: process.env }),
    packaged: app.isPackaged,
    dataDir,
    log: (line) => serverLog.write(line),
    env: process.env,
  });
  try {
    localServer = await startingServer;
    log.write(`Local server listening on ${localServer.url} (${localServer.lessons} lessons, data in ${dataDir})`);
    return localServer;
  } finally {
    startingServer = null;
  }
}

async function stopLocalServer(): Promise<void> {
  const running = localServer;
  localServer = null;
  if (!running) return;
  try {
    await running.stop();
    log.write('Local server stopped');
  } catch (error) {
    log.write(`Stopping the local server failed: ${String(error)}`);
  }
}

/** Loads the product into the main window, or the "cannot connect" screen when that is impossible. */
async function loadProduct(path = '/home'): Promise<void> {
  const window = mainWindow;
  if (!window || !connection) return;
  let target: string;
  if (connection.mode === 'standalone') {
    // Loading the library takes a moment on the first request of a session: show the window with a
    // "starting" screen first instead of nothing.
    if (!localServer) await window.loadURL(`${SHELL_ORIGIN}/starting.html`).catch(() => undefined);
    try {
      await ensureLocalServer();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      log.write(`The local server could not start: ${error instanceof Error && error.stack ? error.stack : message}`);
      if (!window.isDestroyed()) await window.loadURL(errorPage('standalone', message)).catch(() => undefined);
      return;
    }
    target = APP_ORIGIN + path;
  } else {
    target = connection.serverUrl + path;
  }
  // A failed load is reported by "did-fail-load" below, which shows the error screen.
  if (!window.isDestroyed()) await window.loadURL(target).catch(() => undefined);
}

function openMainWindow(): void {
  if (!connection) return;
  const previous = mainWindow;
  const window = createMainWindow({
    settings,
    distDir,
    devTools,
    info: {
      version: app.getVersion(),
      mode: connection.mode,
      serverUrl: connection.mode === 'hosted' ? connection.serverUrl : null,
      connectionSettings: canChangeConnection(BUILD),
    },
  });
  mainWindow = window;
  previous?.destroy();

  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null;
  });
  window.webContents.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
    // -3 is "aborted": a newer navigation replaced this one.
    if (!isMainFrame || code === -3 || originOf(url) === SHELL_ORIGIN) return;
    log.write(`Could not load ${url}: ${description} (${code})`);
    void window.loadURL(errorPage(connection?.mode === 'hosted' ? 'hosted' : 'standalone', description)).catch(() => undefined);
  });
  window.webContents.on('render-process-gone', (_event, details) => {
    log.write(`The window's process ended (${details.reason}); reloading`);
    if (details.reason !== 'clean-exit' && !window.isDestroyed()) void loadProduct();
  });

  Menu.setApplicationMenu(
    buildMenu({
      go: navigateTo,
      goBack: () => mainWindow?.webContents.navigationHistory.goBack(),
      goForward: () => mainWindow?.webContents.navigationHistory.goForward(),
      openConnection: canChangeConnection(BUILD) ? () => openConnectWindow() : null,
      dataDir,
      logsDir,
      standalone: connection.mode === 'standalone',
      devTools,
    }),
  );
  void loadProduct();
}

/** Menu > Go. Inside the product this is a client-side navigation; from the error screen it is a fresh load. */
function navigateTo(path: string): void {
  const window = mainWindow;
  if (!window || !isAppPath(path)) return;
  if (originOf(window.webContents.getURL()) === productOrigin()) window.webContents.send(IPC.navigate, path);
  else void loadProduct(path);
  if (window.isMinimized()) window.restore();
  window.focus();
}

async function applyConnection(next: Connection): Promise<void> {
  connection = next;
  if (next.mode === 'hosted') await stopLocalServer();
  openMainWindow();
}

// ---------------------------------------------------------------------------------------------------------
// The connection window
// ---------------------------------------------------------------------------------------------------------

function openConnectWindow(): void {
  // A build that belongs to one community has nothing to choose.
  if (!canChangeConnection(BUILD)) return;
  if (connectWindow) {
    connectWindow.focus();
    return;
  }
  const parent = mainWindow ?? undefined;
  const window = new BrowserWindow({
    width: 560,
    height: 640,
    minWidth: 420,
    minHeight: 560,
    parent,
    modal: parent !== undefined,
    show: false,
    resizable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    title: BRAND.name,
    backgroundColor: backgroundColor(),
    icon: process.platform === 'darwin' ? undefined : join(distDir, 'icon.png'),
    webPreferences: {
      preload: join(distDir, 'connect-preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webviewTag: false,
      devTools,
    },
  });
  connectWindow = window;
  window.setMenuBarVisibility(false);
  window.once('ready-to-show', () => window.show());
  window.on('closed', () => {
    connectWindow = null;
    // Closing the first-run window without choosing leaves nothing to show.
    if (!connection && !quitting) app.quit();
  });
  void window.loadURL(`${SHELL_ORIGIN}/connect.html`);
}

function fromConnectWindow(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
  return connectWindow !== null && event.sender === connectWindow.webContents && originOf(event.senderFrame?.url ?? '') === SHELL_ORIGIN;
}

function fromMainWindow(event: IpcMainEvent): boolean {
  if (mainWindow === null || event.sender !== mainWindow.webContents) return false;
  const origin = originOf(event.senderFrame?.url ?? '');
  return origin !== null && allowedOrigins().includes(origin) && event.senderFrame === mainWindow.webContents.mainFrame;
}

async function saveConnection(choice: unknown): Promise<ConnectResult> {
  const candidate = choice as Partial<ConnectChoice> | null;
  let next: Connection;
  if (candidate?.mode === 'standalone') {
    if (!hasLocalServer(BUILD)) return { ok: false, message: 'This app connects to a community. Enter its address.' };
    next = { mode: 'standalone' };
  } else if (candidate?.mode === 'hosted' && typeof (candidate as { serverUrl?: unknown }).serverUrl === 'string') {
    const normalized = normalizeServerUrl((candidate as { serverUrl: string }).serverUrl);
    if (!normalized.ok) return normalized;
    // net.fetch uses the system's proxy settings and certificate store, like the window will.
    const check = await checkServer(normalized.url, (url, init) => net.fetch(url, init));
    if (!check.ok) return check;
    log.write(`Connected to ${check.url} (server ${check.version}, ${check.lessons} lessons)`);
    next = { mode: 'hosted', serverUrl: check.url };
  } else {
    return { ok: false, message: hasLocalServer(BUILD) ? 'Choose one of the two options.' : 'Enter the address of your community.' };
  }
  if (!isConnectionAllowed(BUILD, next)) return { ok: false, message: 'This app belongs to one community and cannot connect to another.' };
  settings.update({ connection: next });
  await applyConnection(next);
  connectWindow?.close();
  return { ok: true };
}

function registerIpc(): void {
  ipcMain.handle(IPC.connectState, (event): ConnectState => {
    if (!fromConnectWindow(event)) throw new Error('Not allowed');
    const stored = settings.get().connection;
    const localAvailable = hasLocalServer(BUILD);
    return {
      name: BRAND.name,
      version: app.getVersion(),
      firstRun: connection === null,
      localAvailable,
      mode: localAvailable ? ((connection ?? stored)?.mode ?? 'standalone') : 'hosted',
      serverUrl: connection?.mode === 'hosted' ? connection.serverUrl : stored?.mode === 'hosted' ? stored.serverUrl : '',
      dataDir,
    };
  });
  ipcMain.handle(IPC.connectSave, async (event, choice: unknown): Promise<ConnectResult> => {
    if (!fromConnectWindow(event)) throw new Error('Not allowed');
    try {
      return await saveConnection(choice);
    } catch (error) {
      log.write(`Saving the connection failed: ${String(error)}`);
      return { ok: false, message: 'Could not save the connection. Please try again.' };
    }
  });
  ipcMain.on(IPC.connectCancel, (event) => {
    if (fromConnectWindow(event)) connectWindow?.close();
  });
  ipcMain.on(IPC.openConnection, (event) => {
    if (fromMainWindow(event)) openConnectWindow();
  });
  ipcMain.on(IPC.retry, (event) => {
    if (fromMainWindow(event)) void loadProduct();
  });
}

// ---------------------------------------------------------------------------------------------------------
// Rules for every window
// ---------------------------------------------------------------------------------------------------------

function hardenWebContents(): void {
  app.on('web-contents-created', (_event, contents) => {
    const guard = (event: { preventDefault(): void }, url: string): void => {
      const decision = decideNavigation(url, allowedOrigins());
      if (decision === 'allow') return;
      event.preventDefault();
      if (decision === 'external') void shell.openExternal(url);
    };
    contents.on('will-navigate', guard);
    contents.on('will-redirect', guard);
    contents.on('will-attach-webview', (event) => event.preventDefault());
    // No second windows: an in-app link stays in the window, anything else goes to the system browser.
    contents.setWindowOpenHandler(({ url }) => {
      const decision = decideNavigation(url, allowedOrigins());
      if (decision === 'allow') void contents.loadURL(url);
      else if (decision === 'external' && isExternalUrl(url)) void shell.openExternal(url);
      return { action: 'deny' };
    });
  });

  const permissions = session.defaultSession;
  permissions.setPermissionRequestHandler((contents, permission, callback) => {
    callback(isPermissionGranted(permission, contents?.getURL() ?? '', allowedOrigins()));
  });
  permissions.setPermissionCheckHandler((_contents, permission, requestingOrigin) =>
    isPermissionGranted(permission, requestingOrigin, allowedOrigins()),
  );
}

// ---------------------------------------------------------------------------------------------------------
// Start-up and shutdown
// ---------------------------------------------------------------------------------------------------------

function focusApp(): void {
  const window = connectWindow ?? mainWindow;
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

function start(): void {
  log = openLog(logsDir, 'desktop.log', (line) => console.log(line));
  serverLog = openLog(logsDir, 'server.log');
  settings = new SettingsStore(join(userData, 'desktop-settings.json'));
  log.write(
    `${BRAND.name} desktop ${app.getVersion()}, ${BUILD.edition} edition${BUILD.serverUrl ? ` for ${BUILD.serverUrl}` : ''} ` +
      `(Electron ${process.versions.electron}, Node ${process.versions.node}, ${process.platform} ${process.arch})`,
  );

  app.setAboutPanelOptions({ applicationName: BRAND.name, applicationVersion: app.getVersion(), copyright: BRAND.legalName });
  hardenWebContents();
  handleAppProtocol(session.defaultSession, {
    localServerUrl: () => localServer?.url ?? null,
    shellDir: join(distDir, 'shell'),
    onError: (message) => log.write(message),
  });
  registerIpc();
  nativeTheme.themeSource = 'system';

  const startup = startupConnection({
    build: BUILD,
    serverUrlSwitch: app.commandLine.hasSwitch('server-url') ? app.commandLine.getSwitchValue('server-url') : null,
    standaloneSwitch: app.commandLine.hasSwitch('standalone'),
    stored: settings.get().connection,
  });
  for (const note of startup.notes) log.write(note);
  connection = startup.connection;
  if (connection) openMainWindow();
  else openConnectWindow();
}

if (!app.requestSingleInstanceLock()) {
  // Another instance owns the profile (and, in standalone mode, the database): hand over and leave.
  app.quit();
} else {
  app.on('second-instance', focusApp);
  app.on('activate', () => {
    // macOS: the dock icon was clicked while no window is open.
    if (BrowserWindow.getAllWindows().length > 0) focusApp();
    else if (connection) openMainWindow();
    else openConnectWindow();
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  app.on('before-quit', (event) => {
    if (quitting) return;
    quitting = true;
    if (!localServer && !startingServer) return;
    // Let the server finish its requests and close the database before the process ends.
    event.preventDefault();
    const giveUp = setTimeout(() => app.exit(0), 8000);
    void (startingServer ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => stopLocalServer())
      .finally(() => {
        clearTimeout(giveUp);
        app.quit();
      });
  });
  void app.whenReady().then(start);
}

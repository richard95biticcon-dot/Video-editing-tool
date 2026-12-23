/** The contracts between the shell's pages and the main process (implemented in src/preload and src/main/main.ts). */

/** IPC channel names. */
export const IPC = {
  /** main window -> main: open the connection window */
  openConnection: 'guild:open-connection',
  /** main window -> main: load the product again (after "cannot connect") */
  retry: 'guild:retry',
  /** main -> main window: go to an in-app path without reloading */
  navigate: 'guild:navigate',
  /** connection window -> main (invoke): what to show */
  connectState: 'guild:connect:state',
  /** connection window -> main (invoke): validate, check and store the choice */
  connectSave: 'guild:connect:save',
  /** connection window -> main: close without changing anything */
  connectCancel: 'guild:connect:cancel',
} as const;

export interface ConnectState {
  /** The product name. */
  name: string;
  version: string;
  /** True until a choice has been stored: the window is then the first thing the member sees. */
  firstRun: boolean;
  /** True only in the local edition: "use it on this computer" is then offered next to "connect to a community". */
  localAvailable: boolean;
  mode: 'standalone' | 'hosted';
  serverUrl: string;
  /** Where the local edition keeps its database. */
  dataDir: string;
}

export type ConnectChoice = { mode: 'standalone' } | { mode: 'hosted'; serverUrl: string };
export type ConnectResult = { ok: true } | { ok: false; message: string };

/** `window.guildConnect` in the connection window. */
export interface ConnectBridge {
  state(): Promise<ConnectState>;
  save(choice: ConnectChoice): Promise<ConnectResult>;
  cancel(): void;
}

/** `window.guildDesktop` in the main window; the web app reads it (apps/web/src/platform/desktop.ts). */
export interface DesktopBridge {
  version: string;
  platform: string;
  mode: 'standalone' | 'hosted';
  serverUrl?: string;
  /** Absent in a build that belongs to one community. */
  openConnectionSettings?: () => void;
  retry(): void;
}

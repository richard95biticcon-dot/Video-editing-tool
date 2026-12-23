/**
 * The bridge the desktop shell's preload script exposes as `window.guildDesktop` (apps/desktop/src/preload).
 * Every member is optional: the web app must keep working in an older shell.
 */
export interface DesktopBridge {
  /** Version of the desktop app. */
  version?: string;
  /** "standalone": the app runs its own server on this computer. "hosted": it is connected to a community's server. */
  mode?: 'standalone' | 'hosted';
  /** The server the app is connected to (hosted mode), e.g. "https://guild.example.com". */
  serverUrl?: string;
  /** Opens the shell's connection window. Absent when the app was built for one community: there is nothing to change. */
  openConnectionSettings?: () => void;
}

export function desktopBridge(): DesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge: unknown = window.guildDesktop;
  return typeof bridge === 'object' && bridge !== null ? (bridge as DesktopBridge) : null;
}

import { normalizeServerUrl } from './connection.ts';
import type { Connection } from './settings.ts';

/**
 * Which desktop app this is. Decided when the shell is compiled (build.mjs, see packaging.mjs) and never at
 * run time: no switch, setting or file on the member's computer can turn one edition into the other.
 *
 *   community   A client of a hosted community, and the only edition that is handed to members. It has no
 *               server and no lesson library: every lesson comes from the community's server, for the account
 *               that is signed in. When `serverUrl` is set the build belongs to that one community.
 *   local       The owner's own copy: the server, the web build and the whole library ship inside the app and
 *               run on this computer, for the one person who uses it.
 *
 * No Electron imports, so the rules are unit-tested directly.
 */
export interface BuildInfo {
  edition: 'community' | 'local';
  /** The community this build is tied to, as an origin ("https://guild.example.com"); null when the app asks. */
  serverUrl: string | null;
}

declare const __GUILD_DESKTOP_BUILD__: BuildInfo | undefined;

/** Code that was not compiled by build.mjs (unit tests) is the community edition: the one that carries nothing. */
export const BUILD: BuildInfo = typeof __GUILD_DESKTOP_BUILD__ === 'undefined' ? { edition: 'community', serverUrl: null } : __GUILD_DESKTOP_BUILD__;

/** Only the local edition has a server to run on this computer. */
export const hasLocalServer = (build: BuildInfo): boolean => build.edition === 'local';

/** A build that is tied to one community has nothing to choose, so it shows no connection window or menu item. */
export const canChangeConnection = (build: BuildInfo): boolean => build.edition === 'local' || build.serverUrl === null;

/** Whether this build may use a connection at all (a stored choice, or one a window asks for). */
export function isConnectionAllowed(build: BuildInfo, connection: Connection): boolean {
  if (connection.mode === 'standalone') return hasLocalServer(build);
  return canChangeConnection(build) || connection.serverUrl === build.serverUrl;
}

export interface StartupInput {
  build: BuildInfo;
  /** `--server-url=<address>`; null when the switch is absent. */
  serverUrlSwitch: string | null;
  /** `--standalone` */
  standaloneSwitch: boolean;
  /** The choice saved by an earlier run (desktop-settings.json). */
  stored: Connection | null;
}

export interface StartupDecision {
  /** null: ask (open the connection window). */
  connection: Connection | null;
  /** Lines for the log: switches and stored choices that were not followed, and why. */
  notes: string[];
}

/**
 * Where the app gets its data from at start-up, in order: a command-line switch (one run, nothing stored), the
 * community the build is tied to, the stored choice. Running on this computer is only ever an answer in the
 * local edition: the community edition ignores `--standalone` and a stored "standalone" choice (left by a local
 * edition that used the same profile) and asks for the community's address instead.
 */
export function startupConnection(input: StartupInput): StartupDecision {
  const { build, stored } = input;
  const notes: string[] = [];

  if (input.serverUrlSwitch !== null) {
    const normalized = normalizeServerUrl(input.serverUrlSwitch);
    if (normalized.ok) return { connection: { mode: 'hosted', serverUrl: normalized.url }, notes };
    notes.push(`Ignoring --server-url: ${normalized.message}`);
  }
  if (input.standaloneSwitch) {
    if (hasLocalServer(build)) return { connection: { mode: 'standalone' }, notes };
    notes.push('Ignoring --standalone: this app connects to a community and has no server or library of its own.');
  }
  if (build.edition === 'community' && build.serverUrl !== null) {
    return { connection: { mode: 'hosted', serverUrl: build.serverUrl }, notes };
  }
  if (stored && !isConnectionAllowed(build, stored)) {
    notes.push('The stored connection is not available in this app; asking for the community address.');
    return { connection: null, notes };
  }
  return { connection: stored, notes };
}

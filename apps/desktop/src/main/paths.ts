import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** The three things the standalone app needs besides itself. */
export interface Resources {
  /** The server bundle built by apps/server (`dist/server.mjs`): one file, no node_modules. */
  serverBundle: string;
  /** The built web app (`apps/web/dist`). */
  webDist: string;
  /** The lesson library (`content/`). */
  contentDir: string;
}

export interface ResourceOptions {
  packaged: boolean;
  /** `process.resourcesPath`: where electron-builder puts `extraResources`. */
  resourcesPath: string;
  /** The folder of the desktop package (apps/desktop) when running from a checkout. */
  appDir: string;
  env: Record<string, string | undefined>;
}

/**
 * Packaged: everything is under the app's resources folder (see `extraResources` in electron-builder.config.mjs).
 * From a checkout: the builds in the repository, each overridable with an environment variable for tests.
 */
export function resolveResources(options: ResourceOptions): Resources {
  if (options.packaged) {
    return {
      serverBundle: join(options.resourcesPath, 'server', 'server.mjs'),
      webDist: join(options.resourcesPath, 'web'),
      contentDir: join(options.resourcesPath, 'content'),
    };
  }
  const repo = resolve(options.appDir, '..', '..');
  const { env } = options;
  return {
    serverBundle: resolve(env.GUILD_DESKTOP_SERVER_BUNDLE ?? join(repo, 'apps', 'server', 'dist', 'server.mjs')),
    webDist: resolve(env.GUILD_DESKTOP_WEB_DIST ?? join(repo, 'apps', 'web', 'dist')),
    contentDir: resolve(env.GUILD_DESKTOP_CONTENT_DIR ?? join(repo, 'content')),
  };
}

/** A sentence for each missing piece, or null when everything is in place. */
export function missingResource(resources: Resources, packaged: boolean): string | null {
  const hint = packaged
    ? 'The installation is incomplete. Please install the app again.'
    : 'Run "npm run build" in the repository root first.';
  if (!existsSync(resources.serverBundle)) return `The server is missing (${resources.serverBundle}). ${hint}`;
  if (!existsSync(join(resources.webDist, 'index.html'))) return `The app's interface is missing (${resources.webDist}). ${hint}`;
  if (!existsSync(join(resources.contentDir, 'tracks.json'))) return `The lesson library is missing (${resources.contentDir}). ${hint}`;
  return null;
}

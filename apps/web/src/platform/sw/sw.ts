import type { PrecacheEntry } from './rules.ts';
import { type WorkerScope, installWorker } from './worker.ts';

/**
 * Entry of the service worker. It is not part of the app bundle: the build (src/platform/tooling/sw-plugin.ts)
 * compiles this file on its own into /sw.js and fills in the two constants below from the finished build.
 */
declare const __GUILD_SW_VERSION__: string;
declare const __GUILD_SW_PRECACHE__: PrecacheEntry[];

installWorker(self as unknown as WorkerScope, {
  version: __GUILD_SW_VERSION__,
  precache: __GUILD_SW_PRECACHE__,
  shellUrl: '/index.html',
});

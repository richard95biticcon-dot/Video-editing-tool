import type { Ctx } from './ctx.ts';
import type { Migration } from './db.ts';
import type { App } from './http.ts';

/**
 * A feature of the server. Each module lives in `src/modules/<name>/index.ts` and default-exports one of these.
 *
 * - `migrations` are append-only and named `<name>-NNN-<what>`; they run at startup, after the core's and
 *   after those of the modules listed before this one.
 * - `register` is called once, synchronously, after every migration has run. Add routes under `/api/<name>/...`,
 *   subscribe to events, declare feature flags, stats and registration guards here.
 * - `seed` fills a development database with demo data (`npm run seed`). It must be safe to run twice.
 */
export interface ServerModule {
  name: string;
  migrations: Migration[];
  register(app: App, ctx: Ctx): void;
  seed?(ctx: Ctx): void | Promise<void>;
}

/** Identity helper that gives a module definition its type (and editor completion). */
export const defineModule = (module: ServerModule): ServerModule => module;

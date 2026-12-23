# Marketers Guild

A membership community and learning platform for people who love marketing: a library of ~1,900 lessons across
48 tracks, a social community, gamified progress, and an AI coach that runs on connectable Claude API credits.
One codebase serves the browser, installable mobile (PWA + Capacitor shells) and a standalone desktop app (Electron).

The product name is a working title — it is defined once in `packages/shared/src/brand.ts`.

## Layout

```
apps/server     Hono API on Node 22 + built-in SQLite (node:sqlite). Also serves the built web app.
apps/web        React + Vite + Tailwind single-page app (responsive, installable PWA).
apps/desktop    Electron shell: runs the server locally (standalone) or connects to a hosted one.
apps/mobile     Capacitor shell for iOS / Android around the web build.
packages/shared Contracts used by server and clients: types, zod schemas, brand, plans, domain events.
packages/content Zero-dependency parser / validator / loader for the lesson library (plain .mjs + .d.ts).
content/        The library: tracks.json, curriculum/<track>.json, lessons/<track>/<slug>.md, LESSON_FORMAT.md.
scripts/        Content validators and stats.
e2e/            Playwright end-to-end tests.
```

## Commands

```bash
npm run dev            # server (http://localhost:8787) + web (http://localhost:5173) with hot reload
npm run build          # production build of web and server
npm start              # run the built server, which serves the built web app
npm run typecheck      # tsc --noEmit in every workspace
npm test               # unit + API tests (vitest) in every workspace
npm run e2e            # Playwright end-to-end tests against a production build
npm run content:validate   # validate every curriculum and lesson
npm run content:stats      # how much of the library is written and valid
```

## Rules for anyone (human or agent) changing this repo

- **Installing packages:** several agents may share this checkout. Never run a bare `npm install`. Always
  serialize through the lock: `flock .npm-install.lock npm install -w <workspace> <package>`.
- **Do not run git commands** when working as a sub-agent; the orchestrating session commits.
- **Stay in your lane:** edit only the files your task owns. Shared entry points (the server module registry,
  the web router, the app shell) already import every module/feature — fill in your own directory instead of
  editing them. If you truly need a change in someone else's file, make the smallest possible edit.
- TypeScript is strict. No `any` unless unavoidable and commented. No dead code, no TODO placeholders.
- Never hard-code the product name — use `BRAND` from `@guild/shared`.
- Never log or return secrets (API keys, password hashes, session tokens).

## Server (`apps/server`)

- ESM TypeScript, run with `tsx` in development and bundled with esbuild to `dist/server.mjs` for production.
- **Zero native dependencies**: SQLite is `node:sqlite` (`DatabaseSync`), passwords use `node:crypto` scrypt,
  ids use `node:crypto`. This is what lets the same server bundle run inside Electron.
- `src/app.ts` exports `createApp(options)` returning `{ app, ctx, close }` (used by `main.ts`, tests and Electron).
- `src/core/` holds everything modules share: config, db + migrations, auth and sessions, users, errors,
  validation, rate limiting, the typed event bus, the realtime (SSE) hub, settings store, secret encryption,
  and the content service (the in-memory lesson library loaded through `@guild/content/node`).
- **Modules** live in `src/modules/<name>/` and export a `ServerModule` (`name`, `migrations`, `register(app, ctx)`).
  They are listed in `src/modules/index.ts`. Modules never import each other: they talk through the event bus
  (`ctx.bus.emit` / `ctx.bus.on`, typed by `DomainEvents` in `@guild/shared`) and through the HTTP API.
- Every JSON endpoint lives under `/api` and returns the `ApiResponse<T>` envelope from `@guild/shared`
  (`{ ok: true, data }` or `{ ok: false, error: { code, message, details? } }`). Throw `AppError` for failures.
- Validate every request body and query with zod schemas from `@guild/shared/<feature>`.
- Authorization helpers: `requireAuth`, `requireRole(role)`, `requireTier(tier)`. Lesson access is decided only by
  `canAccessLesson` in `@guild/shared`.
- Migrations are append-only, namespaced by module (`learning-001-progress`, ...), and run at startup.
  Tables are prefixed by module where a clash is possible. All timestamps are ISO-8601 UTC strings.
- Tests: `vitest` against `createApp` with a temporary database (`createTestApp()` in `src/testing.ts`).
  Every module ships API tests for its main flows, including authorization failures.

## Web (`apps/web`)

- React + React Router + TanStack Query + Tailwind CSS v4. Icons: `lucide-react`.
- `src/ui/` is the design system (buttons, inputs, cards, dialogs, tabs, toasts, skeletons, empty states...).
  Build screens from it; do not restyle primitives per feature. Light and dark themes come from CSS variables.
- `src/lib/api.ts` is the only way to call the server (handles the envelope, cookies, bearer tokens for native
  shells, and `ApiError`). `src/lib/realtime.ts` exposes the server-sent event stream.
- **Features** live in `src/features/<name>/` and export `routes` (and optionally `publicRoutes` and `nav`) from
  `index.tsx`; `src/app/router.tsx` composes them. Features do not import each other's internals. The only
  cross-feature imports are the **slot components** below, which always exist (as stubs until implemented).
- Mobile first: every screen must work at 360px wide with touch targets of at least 44px, and scale up to desktop.
  The shell shows a bottom tab bar on small screens and a sidebar on large ones, and respects safe-area insets.
- Every data view handles loading (skeletons), empty and error states. Forms show field-level validation errors.
- Accessibility: semantic HTML, labelled controls, visible focus, keyboard-operable dialogs and menus.

### Slot components (stable paths and props)

| Path under `apps/web/src/features/` | Props | Used by |
| --- | --- | --- |
| `learning/widgets/ContinueLearning.tsx` | none | home dashboard |
| `learning/widgets/UserLearningStats.tsx` | `{ userId: string }` | profile page |
| `gamification/widgets/ProgressSummary.tsx` | none | home dashboard |
| `gamification/widgets/LeaderboardMini.tsx` | none | home dashboard |
| `gamification/XpChip.tsx` | none | app shell top bar |
| `gamification/BadgeShelf.tsx` | `{ userId: string }` | profile page |
| `community/widgets/LatestPosts.tsx` | none | home dashboard |
| `community/LessonDiscussion.tsx` | `{ lessonId: string; lessonTitle: string }` | lesson page |
| `messaging/NotificationBell.tsx` | none | app shell top bar |
| `messaging/widgets/UpcomingEvents.tsx` | none | home dashboard |
| `ai/LessonCoach.tsx` | `{ lessonId: string; lessonTitle: string }` | lesson page |
| `ai/widgets/CoachPrompt.tsx` | none | home dashboard |
| `../platform/InstallPrompt.tsx` (i.e. `apps/web/src/platform/InstallPrompt.tsx`) | none | settings page |

Each is a default export. `apps/web/src/platform/index.ts` additionally exports `initPlatform(): void`, called once from `main.tsx`
(service worker registration, native-shell setup).

## Shared contracts (`packages/shared`)

- `core.ts` (users, auth, API envelope, pagination, search hits), `events.ts` (domain events), `plans.ts`
  (plans and access rules), `brand.ts`. Feature contracts go in `src/<feature>.ts` and are imported by subpath:
  `import { ... } from '@guild/shared/learning'`.
- The package is consumed as TypeScript source (no build step).

## Content

- Format, writing standard and honesty rules: `content/LESSON_FORMAT.md`. Lessons are original writing that
  credits the thinkers whose ideas they build on; they never reproduce source text.
- The server loads only lessons that pass validation, so a broken file can never reach members.
- Access: module 1 of every track is free; the rest needs Pro (`packages/shared/src/plans.ts`).

## AI

- The AI coach and tools call Claude through the official `@anthropic-ai/sdk` only, from the server.
- Credentials are "AI connections": a platform connection (set by an admin or `ANTHROPIC_API_KEY`) that spends
  members' AI credits, or a member's own key (unlimited use, encrypted at rest with the server's `APP_SECRET`).
- Default model `claude-opus-5-6`; streaming responses; handle `stop_reason: "refusal"`.

## Server conventions (as built)

This section describes the server foundation exactly as it exists in `apps/server`. Every example is taken from
code that runs in the test suite: the complete example module is `apps/server/test/module-example.test.ts`
(migration, routes, guards, events, settings, stats, seed and tests in one file) — read it once before you start.

### Where things are, and what you may edit

```
apps/server/src/app.ts            createApp(options) -> { app, ctx, close }        (core, do not edit)
apps/server/src/main.ts           startServer(options), signal handling           (core, do not edit)
apps/server/src/core/**           everything below                                (core, do not edit)
apps/server/src/core/index.ts     the ONE import path for modules
apps/server/src/modules/index.ts  registry: learning, community, messaging, gamification, ai, billing, admin
apps/server/src/modules/<name>/   YOUR directory: index.ts (default export) + any other files and tests
apps/server/src/testing.ts        createTestApp(), FIXTURE, TEST_PASSWORD
apps/server/test/fixtures/content the fixture library used by every test (2 tracks, 6 valid lessons, 1 broken file)
packages/shared/src/<feature>.ts  your API contract (types + zod schemas), imported as '@guild/shared/<feature>'
```

- Replace the stub in `src/modules/<name>/index.ts`. The registry already imports it: never edit
  `src/modules/index.ts`, `src/app.ts` or anything in `src/core/`.
- Import core things only from `'../../core/index.ts'` (relative imports carry the `.ts` extension), contracts from
  `'@guild/shared'` / `'@guild/shared/<feature>'`. Never import another module's directory.
- Routes live under `/api/<name>/...` (short aliases such as `/api/tracks` are fine for your own resources). Tables that
  could clash are prefixed with the module name. Realtime message types are `<name>.<event>`. Setting keys, rate limit
  names and stats groups start with `<name>.` / are `<name>`.
- New npm packages must be pure JavaScript (the bundle has no `node_modules` at runtime; `build.mjs` fails if a
  package cannot be bundled). `@anthropic-ai/sdk` bundles fine.

Commands (run from `apps/server`, or from the root with `-w @guild/server`):

```bash
npx tsc --noEmit -p apps/server                 # typecheck (from the repo root)
cd apps/server && npx vitest run                # all server tests
cd apps/server && npx vitest run src/modules/learning   # one module's tests
node apps/server/build.mjs                      # bundle to apps/server/dist/server.mjs
npm run seed                                    # demo members + every module's seed hook (never in production)
```

### The module contract

```ts
// apps/server/src/core/module.ts
export interface ServerModule {
  name: string;                          // lowercase letters/digits, unique, e.g. "learning"
  migrations: Migration[];               // append-only, ids "<name>-NNN-<what>"
  register(app: App, ctx: Ctx): void;    // synchronous; called once, after ALL migrations have run
  seed?(ctx: Ctx): void | Promise<void>; // demo data for `npm run seed`; must be safe to run twice
}
```

Start-up order: core migrations, then each module's migrations in registry order, then the core routes, then
each module's `register` in registry order, then static hosting. A module that throws in `register` (or has a bad
migration) stops the server with a message naming it — so keep `register` free of I/O beyond SQL.

A module file looks like this (from the example module; a real one imports from `'../../core/index.ts'`):

```ts
import { type Page, canAccessLesson, requiredTierForLesson } from '@guild/shared';
import { z } from 'zod';
import {
  type Ctx, AppError, PageQuerySchema, authUser, decodeCursor, defineModule, newId, nowIso, ok,
  parseBody, parseQuery, requireAuth, requireRole, requireTier, toPage,
} from '../../core/index.ts';

export default defineModule({
  name: 'bookmarks',
  migrations: [/* see "Migrations" */],
  register(app, ctx) {
    const { db, bus, content, realtime, users } = ctx;
    const log = ctx.log.child('bookmarks');
    /* routes, bus.on(...), ctx.stats.register(...), ctx.features.set(...) */
  },
  seed(ctx) {
    /* INSERT OR IGNORE demo rows */
  },
});
```

### ctx — what every module receives

| Member | What it is |
| --- | --- |
| `ctx.config` | Resolved configuration (`Config` in `core/config.ts`): `env`, `isProduction`, `version`, `port`, `host`, `dataDir`, `databasePath`, `contentDir`, `webDist`, `appSecret` (never log it), `publicUrl`, `corsOrigins`, `registration`, `adminEmail`, `anthropicApiKey` (`string \| null`), `stripe` (`secretKey`, `webhookSecret`, `publishableKey`, `prices.{proMonthly,proYearly,eliteMonthly,eliteYearly}`, each `string \| null`), `standalone`, `cookieSecure`, `trustProxy`, `bodyLimitBytes`, `rateLimits`, `scryptCost`, `logLevel`. |
| `ctx.db` | SQLite helpers (below). |
| `ctx.log` | `debug / info / warn / error(message, fields?)` and `child(scope)`. Use `ctx.log.child('<name>')`. Pass errors as `{ error: err }`. Never log secrets. |
| `ctx.bus` | Typed domain events: `on(event, handler) -> unsubscribe`, `emit(event, payload)`, `settled()` (tests). |
| `ctx.realtime` | `publish(userId, message)`, `publishMany(userIds, message)`, `broadcast(message, filter?)`, `isOnline(userId)`, `onlineUserIds()`, `connectionCount()`, `disconnect(userId)`, `disconnectAll()`. A message is `{ type, data }` (`RealtimeMessage`). |
| `ctx.content` | The validated lesson library in memory (below). |
| `ctx.settings` | Key/value JSON store: `get<T>(key, fallback?)`, `set(key, value)`, `delete(key)`, `has(key)`, `define(key, zodSchema, fallback) -> { key, get(), set(value), reset() }`. |
| `ctx.secrets` | `encrypt(plaintext)` / `decrypt(sealed)` / `tryDecrypt(sealed)` (AES-256-GCM keyed from `APP_SECRET`), `mask(secret)` for display (`"sk-ant-…1234"`), `sign(value)` / `verify(value, signature)` (HMAC). |
| `ctx.users` | Members (below). |
| `ctx.auth` | `createUser(input)`, `createSession(userId, meta?) -> { token, session }`, `resolveToken(token, via)`, `revokeSession(id)`, `revokeSessions(userId, exceptSessionId?)`, `verifyPassword(userId, password)`, `setPassword(userId, password, keepSessionId?)`. |
| `ctx.features` | Flags shown in `GET /api/config`: `set('ai' \| 'billing', boolean \| (() => boolean))`, `get(name)`, `all()`. Pass a function when the answer changes at runtime. |
| `ctx.registration` | `mode()` (`'open' \| 'invite' \| 'closed'`), `setMode(mode \| null)` (admin override, stored in settings; `null` returns to the configured default), `guards`. |
| `ctx.registrationGuards` | The same array as `ctx.registration.guards`. Push a function that may reject a sign-up (below). |
| `ctx.stats` | `register(name, () => Record<string, number>)` (throws if the name is taken), `collect()`, `names()`. The core registers `members` and `library`. |
| `ctx.rateLimit(options)` | Sliding-window middleware: `{ name, limit, windowMs, key?, message? }`. Keyed by member id, or client address when signed out. |
| `ctx.rateLimiter(options)` | The same limiter without the middleware: `{ name, limit, windowMs } -> { take(key) -> { allowed, remaining, retryAfterSeconds }, reset(key) }`; throw `rateLimited(decision, message?)`. |
| `ctx.csp` | `allow(directive, ...sources)` extends the web app's Content-Security-Policy (for example `ctx.csp.allow('script-src', 'https://js.stripe.com')`). |
| `ctx.onClose(hook)` | Cleanup (timers, connections) when the app closes. Every `setInterval` you start needs one, and should be `.unref()`ed. |

Rate limit names are unique per app (defining one twice throws), so create each limiter once inside `register`, not
per request. Limits are in memory and are switched off in tests unless you pass `createTestApp({ rateLimits: true })`.

#### ctx.db

```ts
db.get<T>(sql, ...params): T | undefined      // first row
db.all<T>(sql, ...params): T[]                // every row
db.run(sql, ...params): { changes, lastInsertRowid }
db.exec(sql): void                            // several statements, no parameters (DDL)
db.transaction(() => T): T                    // commits on return, rolls back on throw; nests as savepoints
db.raw                                        // the node:sqlite DatabaseSync, if the helpers are not enough
```

- Parameters are positional (`?`) or one object of named parameters (`:name` in SQL, `{ name }` in the object).
  A key the statement does not use is an error ("Unknown named parameter"); a parameter missing from the object
  is bound as `NULL`. Booleans are stored as `0/1`, `undefined` as `NULL`.
- `node:sqlite` is synchronous. **Never `await` inside `db.transaction`** (it throws if the callback returns a
  promise): do the async work first (an API call, password hashing), then write.
- The database runs in WAL mode with foreign keys on and a 5 s busy timeout. FTS5 is available.
- Columns are `snake_case`, API fields `camelCase`: map rows explicitly. Timestamps are ISO-8601 UTC strings from
  `nowIso()` / `isoFromNow(ms)`. Ids are `newId()`: 26 lowercase characters that sort by creation time and are
  strictly increasing within the process, so `ORDER BY id DESC` is "newest first" and ids make good cursors.
  `newId(timestampMs)` backdates an id (seeding history). `randomToken(bytes?)` and `sha256Hex(value)` are there
  for tokens: store only the hash.
- `users.id` is the foreign key target: `user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE`.
  Read member columns through `ctx.users`, never `SELECT * FROM users` (it holds the password hash); when you must
  join, select `USER_COLUMNS`-style explicit columns.

### How to write a migration

```ts
migrations: [
  {
    id: 'bookmarks-001-init',
    sql: `
      CREATE TABLE bookmarks (
        id         TEXT PRIMARY KEY,
        user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        lesson_id  TEXT NOT NULL,
        note       TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        UNIQUE (user_id, lesson_id)
      );
      CREATE INDEX bookmarks_by_user ON bookmarks (user_id, id);
    `,
  },
  // Shipped migrations are never edited. A later change is a new entry:
  {
    id: 'bookmarks-002-pinned',
    up(db) {
      db.exec('ALTER TABLE bookmarks ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0');
      db.run('UPDATE bookmarks SET pinned = 1 WHERE note <> ?', '');
    },
  },
],
```

- The id must match `<module name>-<3 digits>-<kebab-name>` and start with your module's name; give exactly one of
  `sql` (one or more statements) or `up(db)`. Each migration runs once, in its own transaction, in array order, and
  is recorded in `_migrations`. A failing migration is rolled back and stops start-up with its id in the message.
- Editing a migration that was already applied changes nothing (the server logs a warning): append a new one.
  While developing, delete `data/` to start from an empty database.
- Core tables you can reference: `users` (`id, email, handle, name, headline, bio, avatar_url, role, tier, xp, level,
  streak, onboarded, onboarded_at, business, settings, ai_credits, status, created_at, updated_at, last_seen_at`),
  `sessions`, `settings`. Do not alter them from a module.

### How to write a route

Every `/api` response is the envelope. Return `ok(c, data, status?)`; throw `AppError` for every expected failure.
The session is already resolved for every `/api` request, and unknown paths, malformed JSON, oversized bodies and
unexpected errors are turned into envelopes for you (unexpected errors are logged and answered with `internal`,
without details).

```ts
const CreateBookmarkSchema = z.object({
  lessonId: z.string().min(3).max(200),
  note: z.string().trim().max(500).default(''),
});

app.post(
  '/api/bookmarks',
  requireAuth,
  ctx.rateLimit({ name: 'bookmarks.create', limit: 60, windowMs: 60_000 }),
  async (c) => {
    const me = authUser(c);
    const input = await parseBody(c, CreateBookmarkSchema);

    const lesson = content.getLesson(input.lessonId);
    if (!lesson) throw AppError.notFound('Lesson not found');
    if (!canAccessLesson(me.tier, lesson)) throw AppError.upgradeRequired(requiredTierForLesson(lesson));

    const row: BookmarkRow = { id: newId(), user_id: me.id, lesson_id: lesson.id, note: input.note, created_at: nowIso() };
    const inserted = db.run(
      'INSERT OR IGNORE INTO bookmarks (id, user_id, lesson_id, note, created_at) VALUES (:id, :user_id, :lesson_id, :note, :created_at)',
      { ...row },
    );
    if (inserted.changes === 0) throw AppError.fieldConflict('lessonId', 'You already bookmarked this lesson');

    const bookmark = toBookmark(ctx, row);
    realtime.publish(me.id, { type: 'bookmark.created', data: bookmark });
    return ok(c, bookmark, 201);
  },
);
```

A list endpoint with cursor pagination (`Page<T>` from `@guild/shared`; `?limit=` 1-100, default 20):

```ts
app.get('/api/bookmarks', requireAuth, (c) => {
  const me = authUser(c);
  const query = parseQuery(c, PageQuerySchema);
  const before = decodeCursor(query.cursor, z.object({ id: z.string() }))?.id ?? null;
  // Ids sort by creation time, so "newest first" is ORDER BY id DESC. Fetch one extra row to learn if there is more.
  const rows = db.all<BookmarkRow>(
    `SELECT id, user_id, lesson_id, note, created_at FROM bookmarks
      WHERE user_id = ? AND (? IS NULL OR id < ?)
      ORDER BY id DESC LIMIT ?`,
    me.id,
    before,
    before,
    query.limit + 1,
  );
  const page = toPage(rows, query.limit, (last) => ({ id: last.id }));
  const body: Page<Bookmark> = { items: page.items.map((row) => toBookmark(ctx, row)), nextCursor: page.nextCursor };
  return ok(c, body);
});

app.delete('/api/bookmarks/:id', requireAuth, (c) => {
  const me = authUser(c);
  // Scope every write to its owner: someone else's bookmark is "not found", never "forbidden".
  const removed = db.run('DELETE FROM bookmarks WHERE id = ? AND user_id = ?', c.req.param('id'), me.id);
  if (removed.changes === 0) throw AppError.notFound('Bookmark not found');
  return ok(c, {});
});
```

Validation helpers (all throw `bad_request` with `details: { path, message, code }[]`, one entry per field, which
the web forms show next to the fields): `parseBody(c, schema)` (async; an empty body reads as `{}`),
`parseQuery(c, schema)` (repeated keys arrive as arrays; extend `PageQuerySchema` with your filters and use
`z.coerce` for numbers), `parseParams(c, schema)`, `validate(schema, value)`, `readJson(c)` (the raw body).
A sub-app also works: `const sub = new Hono<AppEnv>(); ...; app.route('/api/<name>', sub)`.

Errors and their HTTP status:

| Throw | code | status |
| --- | --- | --- |
| `AppError.badRequest(message?, details?)` | `bad_request` | 400 (413 for an oversized body) |
| `AppError.unauthorized(message?)` | `unauthorized` | 401 |
| `AppError.forbidden(message?)` | `forbidden` | 403 |
| `AppError.notFound(message?)` | `not_found` | 404 |
| `AppError.conflict(message, details?)`, `AppError.fieldConflict(field, message)` (details `{ field, fields: { [field]: message } }`) | `conflict` | 409 |
| `rateLimited(decision, message?)` (sets `Retry-After`) | `rate_limited` | 429 |
| `AppError.upgradeRequired(tier, message?)` (details `{ requiredTier }`) | `upgrade_required` | 402 |
| `AppError.insufficientCredits(message?, details?)` | `insufficient_credits` | 402 |
| `new AppError('ai_not_configured', message)` / `'billing_not_configured'` | same | 503 |
| `new AppError('ai_error', message)` | `ai_error` | 502 |
| anything else that is thrown | `internal` | 500 |

`new AppError(code, message, details?, headers?)` is the general form. Messages are shown to members: write them
as plain sentences.

Streamed answers (the AI coach) authorize and validate first, then stream; compression skips event streams and
the security headers still apply:

```ts
import { streamSSE } from 'hono/streaming';

app.post('/api/probe/stream', requireAuth, async (c) => {
  const { words } = await parseBody(c, z.object({ words: z.array(z.string()).min(1) }));
  return streamSSE(c, async (stream) => {
    for (const word of words) await stream.writeSSE({ event: 'delta', data: JSON.stringify({ text: word }) });
    await stream.writeSSE({ event: 'done', data: JSON.stringify({ words: words.length }) });
  });
});
```

Once the stream has started the status is already 200: report a late failure as a final event (for example
`event: error` with `{ code, message }`), not by throwing.

Request limits and security that already apply to your routes: bodies up to 1 MB (`BODY_LIMIT_BYTES`); CORS with
credentials for `PUBLIC_URL`, `CORS_ORIGINS`, the native shells (`capacitor://localhost`, `http://localhost`,
`https://localhost`, `app://guild`) and, outside production, the Vite dev server; `Cache-Control: no-store` on
API responses unless you set your own; nosniff, referrer policy and frame-ancestors headers everywhere.

### How to guard a route

```ts
app.get('/api/probe/private', requireAuth, (c) => ok(c, { id: authUser(c).id }));
app.get('/api/probe/open', optionalAuth, (c) => ok(c, { viewer: maybeUser(c)?.handle ?? null }));
app.get('/api/probe/moderators', requireRole('moderator'), (c) => ok(c, { role: authUser(c).role }));
app.get('/api/probe/pro', requireTier('pro'), (c) => ok(c, { tier: authUser(c).tier }));
```

- `requireAuth` → 401 `unauthorized` for visitors. `requireRole(role)` → 401, or 403 `forbidden` below the role
  (`member < moderator < admin`). `requireTier(tier)` → 401, or 402 `upgrade_required` with
  `details: { requiredTier }` below the tier (`free < pro < elite`). `requireRole` and `requireTier` include
  `requireAuth`.
- Inside a handler: `authUser(c)` returns the signed-in `User` (throws `unauthorized`), `maybeUser(c)` returns
  `User | null`, `c.get('session')` is `{ id, userId, via: 'cookie' | 'bearer', expiresAt } | null`, and
  `c.get('clientIp')` is the client address. `optionalAuth` only documents that visitors are welcome.
- Lesson access is decided only by `canAccessLesson(tier, lesson)` / `requiredTierForLesson(lesson)` from
  `@guild/shared`, as in the route above.
- Authentication is a session token: browsers send it as the httpOnly cookie `guild_session`, native shells as
  `Authorization: Bearer <token>` (when both are sent, the bearer token wins). Sessions last 30 days and roll
  forward while they are used. Suspended members are rejected everywhere and their streams are closed.
- CSRF: a cookie-authenticated `POST/PUT/PATCH/DELETE` must carry the `X-Guild-Client` header (the web client sends
  `X-Guild-Client: web`), and any mutation whose `Origin` is not an allowed origin or the request's own host is
  refused with 403. Bearer requests are exempt. You do not add anything for this — but never change state in a `GET`.
- Webhooks from other services (no cookie, no `Origin`) pass the CSRF rules; verify their signature yourself from
  the raw body (`await c.req.text()`).

### Members: ctx.users

`User` is the server-side member (`id, email, handle, name, headline, bio, avatarUrl, role, tier, xp, level, streak,
onboarded, business, settings, aiCredits, status, createdAt, updatedAt, lastSeenAt`). It never carries the password
hash, but it does carry the email: **convert before returning it** — `users.toPublic(user)` (`PublicUser`) for
anyone, `users.toMe(user)` (`Me`) only for the member themself.

```ts
users.getById(id) / getByHandle(handle) / getByEmail(email)   // User | null
users.getMany(ids)            // Map<id, User>        one query for a whole list
users.publicByIds(ids)        // Map<id, PublicUser>  attach authors to lists
users.count()
users.update(id, patch)       // name, handle, headline, bio, avatarUrl, onboarded, business, settings (merged),
                              // role, status, xp, level, streak -> User
users.adjustCredits(id, delta)      // atomic; returns the new balance; overspending throws insufficient_credits
users.setCredits(id, amount)        // exact balance (monthly renewal, admin correction)
users.setTier(id, tier, { source, aiCredits? })  // tier (+ credits) in one transaction; emits tier.changed
users.suggestHandle(seed) / isHandleAvailable(handle, exceptUserId?) / touch(id)
```

- `users.update(id, { status: 'suspended' })` also ends the member's sessions and streams. Setting `onboarded` to
  true for the first time emits `user.onboarded`. Gamification stores `xp`, `level` and `streak` through `update`.
- AI credits: spend with `users.adjustCredits(userId, -cost)` and catch nothing — the `insufficient_credits`
  error (402) is the response. New members start with `planFor(tier).monthlyAiCredits`.
- `ctx.auth.createUser({ email, password, name, handle?, role?, tier?, aiCredits?, onboarded?, ... })` creates a
  member exactly like registration does (and emits `user.registered`).
- Registration rules to know: the first account ever created, and the account registered with `ADMIN_EMAIL`,
  become `admin` **and are put on the `elite` tier** (the owner is never locked out of the library); everyone
  else starts as a `free` `member`. The first account can always be created, whatever the registration mode.

Core endpoints (already implemented — do not redefine them):

| Endpoint | Auth | Result |
| --- | --- | --- |
| `POST /api/auth/register` (`RegisterSchema`) | none | 201 `AuthResult`; sets the cookie |
| `POST /api/auth/login` (`LoginSchema`) | none | `AuthResult`; 401 for wrong credentials, 403 when suspended |
| `POST /api/auth/logout` | any | `{}` |
| `GET /api/auth/me` | member | `Me` |
| `PATCH /api/me` (`UpdateMeSchema`) | member | `Me`; `business` and `settings` are merged key by key |
| `POST /api/me/password` (`ChangePasswordSchema`) | member | `{}`; ends the member's other sessions |
| `GET /api/users/:handle` | member | `PublicUser`; 404 for unknown or suspended members |
| `GET /api/config` | none | `PublicConfig` |
| `GET /api/catalog` | none | `Catalog` (cached for 60 s by clients) |
| `GET /api/health` | none | `{ status: 'ok', version, lessons }` |
| `GET /api/stream` | member | server-sent events of `RealtimeMessage` |

### Events and realtime

Modules never import each other; they announce facts on the bus and react to them. Event names and payloads are
`DomainEvents` in `packages/shared/src/events.ts` (add yours there if it is missing — additions only).

```ts
// Other modules are reached through events only. Handlers may be async; a failure is logged, never propagated.
bus.on('lesson.completed', ({ userId, lessonId }) => {
  const removed = db.run('DELETE FROM bookmarks WHERE user_id = ? AND lesson_id = ?', userId, lessonId);
  if (removed.changes > 0) {
    log.debug('bookmark cleared by completion', { userId, lessonId });
    realtime.publish(userId, { type: 'bookmark.removed', data: { lessonId } });
  }
});
```

- `emit` calls the handlers immediately, in subscription order; synchronous handlers have finished when `emit`
  returns. A handler that throws or rejects is logged and affects neither the emitter nor the other handlers.
- Emit **after** your own write is committed (outside `db.transaction`), so subscribers read the new state.
  The core emits `user.registered`, `user.onboarded` and `tier.changed`.
- `ctx.realtime.publish(userId, { type: '<name>.<event>', data })` reaches every open tab and device of that member
  over `GET /api/stream`; offline members simply miss it, so realtime is a hint to refetch, never the only copy of
  the data. The stream starts with `{ type: 'stream.ready', data: {} }`, sends a comment heartbeat every 25 s and
  keeps at most 6 streams per member.

### The lesson library: ctx.content

Loaded with `loadContent` from `@guild/content/node`; only lessons that pass validation are in it. The library
may be empty or partial, and it changes when `reload()` runs — **read from `ctx.content` on every request and never
keep lessons in module-level variables** (use `content.revision` as a cache key, or `content.onReload(listener)`).

```ts
content.tracks        // LoadedTrack[]: id, title, category, tagline, scope, thinkers, curriculum | null,
                      //   planned (PlannedLesson[] from the curriculum), lessons (published LoadedLesson[])
content.lessons       // every published LoadedLesson, track by track, in reading order
content.categories    // { id, title }[]
content.getLesson(id) // id is "<track>/<slug>" -> LoadedLesson | undefined
content.getTrack(id)  // LoadedTrack | undefined
content.lessonsOfTrack(trackId)
content.totals        // { tracks, lessons, minutes }
content.problems      // { file, errors }[] — files that failed validation in the latest load
content.revision / content.loadedAt
content.catalog()     // the Catalog served by GET /api/catalog
content.reload()      // { ok, tracks, lessons, problems, error }; keeps the previous library if the read fails
content.onReload(listener) // -> unsubscribe
```

A `LoadedLesson` has `id, track, slug, title, module, order, level, summary, objectives, buildsOn, tags, updated,
minutes, wordCount, markdown` (the body without the quiz) and `quiz` (`{ question, options, answer, why }[]` —
`answer` is the index of the correct option; never send `answer` or `why` to a client before it has answered).
A lesson a member has progress on can disappear after a reload: handle `getLesson(...) === undefined`.
Set `CONTENT_WATCH=true` to reload automatically while lessons are being written.

### Settings, secrets, feature flags, stats, registration guards

```ts
const limit = ctx.settings.define('bookmarks.limit', z.number().int().min(1).max(10_000), 500);
limit.get();          // validated on every read; the default when nothing valid is stored
limit.set(250);       // validated on write

const sealed = ctx.secrets.encrypt(apiKey);      // store `sealed`; show ctx.secrets.mask(apiKey); never return the key
const key = ctx.secrets.tryDecrypt(sealed);      // null if it was tampered with or APP_SECRET changed

ctx.features.set('ai', () => connected);         // evaluated on every GET /api/config
ctx.features.set('billing', true);

ctx.stats.register('bookmarks', () => ({
  total: db.get<{ n: number }>('SELECT COUNT(*) AS n FROM bookmarks')?.n ?? 0,
}));

ctx.registrationGuards.push(({ input }) => {
  if (input.inviteCode === undefined) return;
  if (input.inviteCode !== 'WELCOME') throw new AppError('forbidden', 'That invite code is not valid');
  return { inviteAccepted: true, onRegistered: (user) => void used.push(user.id) };
});
```

- A registration guard receives `{ input, mode, isFirstUser, clientIp }`, may be async, rejects by throwing an
  `AppError`, and may return `{ inviteAccepted?, onRegistered?(user) }`. In `invite` mode a sign-up succeeds only
  if some guard returned `inviteAccepted: true`; in `closed` mode nobody but the first member can register.
- `ctx.stats.collect()` returns `{ [group]: { [counter]: number } }` for the admin overview; a provider that throws
  contributes `{}` and is logged.

### How to write a test

Tests are vitest files named `*.test.ts` under `apps/server/src/**` (next to your module) or `apps/server/test/`.
Each test app has its own temporary database and the fixture library — never the real `content/`.

```ts
import type { Page } from '@guild/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Bookmark } from '@guild/shared/bookmarks'; // the module's contract
import { type TestApp, FIXTURE, createTestApp } from '../../testing.ts';
import bookmarks from './index.ts';

let t: TestApp;
beforeEach(() => {
  t = createTestApp({ modules: [bookmarks] });
});
afterEach(async () => {
  await t.close();
});

it('enforces plans and roles', async () => {
  const free = await t.signUp();
  const pro = await t.signUp({ tier: 'pro' });
  const admin = await t.signUp({ role: 'admin' });

  const locked = await free.post('/api/bookmarks', { lessonId: FIXTURE.proLesson });
  expect(locked.status).toBe(402);
  expect(locked.error).toMatchObject({ code: 'upgrade_required', details: { requiredTier: 'pro' } });
  expect((await pro.post('/api/bookmarks', { lessonId: FIXTURE.proLesson })).status).toBe(201);

  expect((await pro.get('/api/bookmarks/admin/top')).status).toBe(403);
  expect((await admin.get('/api/bookmarks/admin/top')).status).toBe(200);
  expect((await t.anon.post('/api/bookmarks', { lessonId: FIXTURE.freeLesson })).error?.code).toBe('unauthorized');
});

it('reacts to domain events from other modules and reports stats', async () => {
  const ada = await t.signUp();
  await ada.post('/api/bookmarks', { lessonId: FIXTURE.freeLesson });
  expect(t.ctx.stats.collect().bookmarks).toEqual({ total: 1 });

  t.ctx.bus.emit('lesson.completed', { userId: ada.id, lessonId: FIXTURE.freeLesson, trackId: 'offers', firstTime: true });
  await t.settled();

  expect((await ada.get<Page<Bookmark>>('/api/bookmarks')).data.items).toEqual([]);
});
```

- `createTestApp(options?)` returns `{ app, ctx, close, anon, signUp, client, settled, dataDir }`. Options are any
  `createApp` option (`registration`, `adminEmail`, `anthropicApiKey`, `stripe`, `rateLimits`, `bodyLimitBytes`,
  `logSink`, ...) plus `modules` and `writableContent` (copies the fixture library to a temporary directory so
  the test can add or break files and call `t.ctx.content.reload()`).
- **Pass `modules: [yourModule]`** in your module's tests: you then depend only on the core, not on the other
  teams' modules being finished. Other modules' behaviour is simulated by emitting their events
  (`t.ctx.bus.emit(...)`) and awaiting `t.settled()`. Plain `createTestApp()` loads the whole registry.
- `await t.signUp({ email?, password?, name?, handle?, role?, tier?, aiCredits?, onboarded? })` creates a member
  directly (no HTTP, no rate limit) and returns a client signed in with a bearer token. Defaults: role `member`
  (even for the first member), tier `free`, `onboarded: true`, the free plan's credits. The member has `id`,
  `email`, `handle`, `password`, `token`, `me`, `fresh()` (reload from the database), `update({ tier, role,
  status, aiCredits, xp, ... })`, and `browser` — a second client that authenticates like the web app
  (cookie + `X-Guild-Client`).
- Clients (`t.anon`, a member, `member.browser`, `t.client(headers)`) have `get(path, { query?, headers? })`,
  `post / put / patch(path, body?, init?)`, `delete(path, init?)`, `request(method, path, init?)` and
  `raw(method, path, init?)` (the fetch `Response`, for streams and static files). A response has `status`,
  `headers`, `ok`, `body` (the envelope), `text`, `error` (`{ code, message, details? } | null`) and `data`
  (the payload; reading it throws a readable error when the request failed — so `res.data` doubles as an
  assertion that the call succeeded).
- `FIXTURE` describes the fixture library: `tracks` (`offers`, `email-marketing`), `lessons` (6 ids in library
  order), `freeLesson` (module 1), `proLesson` (module 2), `plannedOnlyLesson` (in the curriculum, not written),
  `quizAnswers` (`[1, 0, 3]`, the same in every fixture lesson) and `invalidFile`. `TEST_PASSWORD` is the default
  password. Do not edit the fixtures; if a test needs other content, use `writableContent`.
- In tests rate limits are off, logging is silent, scrypt is cheap and `publicUrl` is `http://localhost`.
  To assert on log lines pass `logLevel` and `logSink: (level, line) => ...`.
- Every module ships tests for its main flows **and** its authorization failures (401 visitor, 403 wrong role,
  402 wrong tier, 404 for another member's data).

### Configuration and running

- Options passed to `createApp(options)` win over environment variables, which win over defaults; `processEnv: {}`
  ignores the environment. Variables are documented in `.env.example` (loaded from the repository root).
  Relative paths in `DATA_DIR`, `DATABASE_PATH`, `CONTENT_DIR` and `WEB_DIST` are resolved from the repository root.
- Defaults: `PORT=8787`, `HOST=0.0.0.0`, data in `<repo>/data`, content in `<repo>/content`, web build in
  `<repo>/apps/web/dist`, `REGISTRATION=open`. `APP_SECRET` (32+ characters) is required in production; in
  development it is generated once and kept in `DATA_DIR/app-secret`. The built bundle defaults to production.
- The server hosts the web build: hashed files under `/assets/` are cached forever, `index.html`, the service
  worker and the manifest are revalidated, and any other non-`/api` GET falls back to `index.html`. Without a
  build it answers 503 with instructions.
- The desktop shell imports the bundle and calls
  `startServer({ port: 0, standalone: true, dataDir, contentDir, webDist })`, which resolves to
  `{ app, ctx, close, server, port, url, stop }`; `standalone` keeps the generated secret in `dataDir`, listens on
  `127.0.0.1` and leaves cookies without `Secure`.

## Web conventions (as built)

Everything below describes code that exists in `apps/web` and is covered by `npm test -w @guild/web`.
Read this before writing a page. Open `/dev/ui` on the dev server to see every component in both themes.

### Where things are, and what you may edit

```
apps/web/
  index.html, vite.config.ts      foundation. Manifest, theme colour and <title> are generated from BRAND.
  public/                         favicon, app icons, theme-init.js. A service worker goes here as /sw.js.
  src/main.tsx                    calls initPlatform() once, then renders <App />
  src/app/                        FOUNDATION - do not edit: App (providers), router, registry, feature contract,
                                  shell (sidebar, top bar, bottom tabs, /me hub), auth screens, /home, settings
                                  frame, error boundary, not-found page, dev/UiGallery
  src/lib/                        FOUNDATION - do not edit: api, auth, realtime, config, query, platform,
                                  storage, theme, title, cn
  src/ui/                         FOUNDATION - do not edit: the design system (import from '@/ui')
  src/styles/                     tokens.css (design tokens) and index.css (Tailwind theme, type scale, prose)
  src/test/                       setup.ts and utils.tsx (mockApi, renderApp, makeUser ...)
  src/features/<name>/            YOURS: index.tsx (routes / publicRoutes / nav), pages/, widgets/, slot files
  src/platform/                   the platform team's: initPlatform() and InstallPrompt
```

Features are `onboarding`, `learning`, `community`, `messaging`, `gamification`, `ai`, `billing`, `admin`.
Every route and slot already exists as a stub: replace the file's contents, keep its path and default export.
Imports use the `@/` alias and always carry the file extension: `import { api } from '@/lib/api.ts'`.

### The feature contract (`src/app/feature.tsx`)

`src/features/<name>/index.tsx` exports `routes`, and optionally `publicRoutes` and `nav`.
`src/app/registry.ts` lists the eight features and `src/app/router.tsx` composes them; neither needs editing to
add a page, a nav item or a settings tab.

```tsx
// src/features/learning/index.tsx (abridged)
import { Bookmark, LibraryBig, Route } from 'lucide-react';
import { lazyPage, type FeatureRoute, type NavItem } from '@/app/feature.tsx';

export const routes: FeatureRoute[] = [
  { path: '/learn', element: lazyPage(() => import('./pages/LibraryPage.tsx')), handle: { title: 'Library' } },
  { path: '/learn/:trackId', element: lazyPage(() => import('./pages/TrackPage.tsx')) },
  { path: '/search', element: lazyPage(() => import('./pages/SearchPage.tsx')), handle: { title: 'Search' } },
];

export const nav: NavItem[] = [
  { to: '/learn', label: 'Library', icon: LibraryBig, group: 'learn', order: 10, end: true },
  { to: '/saved', label: 'Saved', icon: Bookmark, group: 'learn', order: 30 },
];
```

- `FeatureRoute` is a React Router `RouteObject` with a typed `handle`. Paths are absolute. Pages are default
  exports loaded with `lazyPage(() => import(...))` (route-level code splitting; the shell owns the Suspense
  fallback and an error boundary that resets on navigation).
- `handle` (`RouteHandle`):
  - `title?: string` - document title ("<title> · <BRAND.name>") and the screen-reader route announcement.
    Pages whose title depends on data call `useDocumentTitle(lesson?.title)` from `@/lib/title.ts`.
  - `layout?: 'default' | 'wide' | 'full'` - `default` is a centred column (max 72rem, gutters, vertical
    padding); `wide` is full width with gutters; `full` gives the page the whole area between the bars with no
    padding (chat, lesson reader). A full page can size itself with `h-(--shell-content-h)`.
  - `hideTabBar?: boolean` - hides the bottom tab bar on small screens (a conversation, a quiz).
  - `chrome?: 'none'` - no shell at all (the `/welcome` wizard) or no public header and footer.
- Where a route lands, decided by its list and path:
  - `publicRoutes` render inside `PublicLayout` (header, footer with the independence notice), signed in or not.
    Wrap a page in `<RedirectIfAuthenticated>` to send members to `/home` (the landing page does).
  - `routes` render inside `<RequireAuth><AppShell>`: `useMe()` is always safe there.
  - `routes` under `/settings` additionally render inside `SettingsLayout`, which draws the "Settings" header and
    the tab row. A settings page renders only its own section (no `PageHeader`).
  - `routes` under `/admin` are additionally wrapped in `<RequireRole role="moderator">`.
- `NavItem`: `{ to, label, icon, group, order?, end?, minRole?, minTier?, badge? }`.
  - `group` is one of `'learn' | 'community' | 'coach' | 'progress' | 'manage' | 'settings'` (`NAV_GROUPS`).
    Items appear in the sidebar (large screens) and on the `/me` hub (phones), grouped and sorted by `order`
    (default 100). Items in the `settings` group become the tabs of `/settings` instead.
  - `end` highlights only on an exact match (use it for a section index such as `/learn`).
  - `minRole` hides the item below that role; `minTier` shows it with a lock below that tier.
  - `badge` is a props-less component rendered at the end of the row (an unread count). It is isolated in an
    error boundary, like every slot.
- The bottom tab bar is fixed: Home, Learn, Community, Coach, Me. A tab stays highlighted for the path prefixes
  listed in `src/app/shell/BottomTabs.tsx`. `/me` is the foundation's hub page for everything else.
- Slot components (table above) are rendered by the shell, `/home` and other features inside an error boundary
  and a Suspense boundary. A dashboard widget renders its own `<Card>` with a `<CardHeader title>` and handles
  its own loading, empty and error states.

### Calling the API (`src/lib/api.ts`)

`api` is the only fetch layer. Paths are relative to `/api`. Helpers return the envelope's `data` or throw
`ApiError`.

```ts
import { api, errorMessage, fieldErrors, isApiError, type ApiError } from '@/lib/api.ts';

const posts = await api.get<Page<Post>>('/community/posts', { query: { space: 'wins', cursor }, signal });
const post = await api.post<Post>('/community/posts', { title, body });
await api.patch<Post>(`/community/posts/${id}`, { title });   // also api.put, api.delete, api.request
const href = api.url('/learn/tracks', { category: 'offers' });  // absolute URL, honours the API origin
```

- Every request sends `X-Guild-Client: web`, `Accept: application/json` and `credentials: 'include'`. Plain
  bodies are sent as JSON; `FormData` / `Blob` / strings pass through. Query values that are `undefined`, `null`
  or `''` are skipped and arrays repeat the key.
- `ApiError` has `code` (the server's `ErrorCode`, or `'network'` / `'invalid_response'`), `message` (safe to
  show), `status` (0 when there was no response), `details` and `transient` (network and 5xx).
  `isApiError(error, 'conflict')` narrows; `errorMessage(error, fallback?)` gives a safe string for anything.
- `fieldErrors(error)` turns `bad_request` zod issues and `conflict` field maps into `{ field: message }`
  (nested paths joined with dots). The register screen (`src/app/auth/RegisterPage.tsx`) does this:

  ```tsx
  } catch (error) {
    // Validation issues and field conflicts (an email already in use) name their field: show them next to it.
    const reported = fieldErrors(error);
    const fields: Errors = {};
    for (const name of FIELD_NAMES) {
      if (reported[name]) fields[name] = reported[name];
    }
    if (Object.keys(fields).length > 0) {
      setErrors(fields);
    } else if (isApiError(error) && /invite/i.test(error.message)) {
      setErrors({ inviteCode: error.message });
    } else {
      setFormError(errorMessage(error));
    }
    setSubmitting(false);
  }
  // ...
  <Field label="Email" error={errors.email}><Input type="email" value={values.email} onChange={set('email')} /></Field>
  ```

- Streaming endpoints (server-sent events over `fetch`, so POST bodies and headers work):

  ```ts
  const controller = new AbortController();
  for await (const { event, data } of api.stream<{ text: string }>('/ai/chat', { body: { message }, signal: controller.signal })) {
    if (event === 'delta') append(data.text);
  }
  ```

  A refused request throws `ApiError` before the first event; an `event: error` frame whose data is
  `{ code, message }` throws mid-stream. `data` is parsed as JSON when it is JSON. Lower level:
  `openStream(path, options)` and `readServerSentEvents(response)`.
- Auth transport: browsers use the httpOnly session cookie. In a native shell (Electron, Capacitor) or when the
  API is on another origin, the token from `AuthResult` is kept in storage and sent as `Authorization: Bearer`.
  The API origin is `VITE_API_URL` at build time; a shell can override it at runtime with
  `window.guildDesktop.apiUrl`, `window.__GUILD_API_URL__` or `setApiBase(url)`.
- A 401 on any path outside `/auth/*` signs the member out locally (`onUnauthorized`); guards then redirect.
- Data fetching is TanStack Query with the defaults in `src/lib/query.ts`: `staleTime` 30 s, retry twice for
  network and 5xx only, never for 4xx, mutations never. Namespace query keys by feature:
  `['learning', 'track', trackId]`. Foundation keys: `queryKeys.me`, `queryKeys.config`, `queryKeys.catalog`.

  ```ts
  // src/lib/config.ts (as shipped)
  export function useCatalog(): UseQueryResult<Catalog, ApiError> {
    return useQuery<Catalog, ApiError>({
      queryKey: queryKeys.catalog,
      queryFn: ({ signal }) => api.get<Catalog>('/catalog', { signal }),
      staleTime: 10 * 60_000,
    });
  }
  ```

- `useConfig()` (`GET /api/config`) and `useCatalog()` (`GET /api/catalog`) are in `@/lib/config.ts`.

### Auth (`src/lib/auth.tsx`)

```tsx
const { status, user, login, register, logout, refresh, updateMe, patchUser } = useAuth();
const me = useMe();                       // inside the shell: never null
const { hasTier, hasRole } = useAccess(); // non-rendering checks for locks and hidden actions

await updateMe({ onboarded: true });      // PATCH /api/me, then the cached member is replaced
patchUser({ xp: me.xp + 10 });            // merge into the cached member without a request

<RequireRole role="moderator">...</RequireRole>
<RequireTier tier="pro" feature="Live events">...</RequireTier>   // otherwise <UpgradePrompt> linking to /upgrade?plan=pro
```

- `status` is `'loading' | 'authenticated' | 'anonymous'`. `refresh()` refetches the member after something
  changed their tier, credits or XP on the server.
- After sign-in or sign-up the screens go to `postAuthPath(user, next)`: `/welcome` while `user.onboarded` is
  false, otherwise the validated `?next=` path or `/home`. The onboarding wizard ends with
  `updateMe({ onboarded: true })` and `navigate('/home', { replace: true })`.
- `<ErrorState error={query.error} />` renders the upgrade prompt by itself for an `upgrade_required` error, so
  a page that simply forwards its query error handles locked content correctly.
- `/register` shows the invite field when `config.inviteOnly` is true and accepts `?invite=CODE`.
- Theme: `useTheme()` from `@/lib/theme.tsx` gives `{ preference, resolved, setPreference }`
  (`'system' | 'light' | 'dark'`). Calling `setPreference` is all a settings screen does: the choice is stored
  locally for the first paint and synced to `settings.theme` on the account by the shell.

### Realtime (`src/lib/realtime.ts`)

One shared `fetch` stream to `GET /api/stream`, opened by the `AuthProvider` while a member is signed in. It
reconnects with backoff (1 s doubling to 30 s, with jitter), immediately when the browser comes back online, and
treats 90 s of silence as a dead connection.

```tsx
import { useRealtime, useRealtimeReconnect } from '@/lib/realtime.ts';

useRealtime<{ id: string }>('notification.new', (data) => { /* exact type */ });
useRealtime('message.*', () => void queryClient.invalidateQueries({ queryKey: ['messaging'] }));  // a namespace
useRealtimeReconnect(() => void queryClient.invalidateQueries({ queryKey: ['messaging'] }));        // missed events
```

The handler may change every render without resubscribing. `'*'` matches everything. Realtime is a hint to
refetch, never the only copy of the data. `useRealtimeStatus()` returns `'idle' | 'connecting' | 'open' |
'reconnecting'`; `realtime.dispatch({ type, data })` injects a message (tests, optimistic UI).

### Other helpers in `src/lib`

- `storage.get(key, fallback)`, `storage.set`, `storage.remove`, and
  `const [value, setValue] = useStoredState('learning.lastTrack', null)` (shared across tabs). Keys are prefixed
  with `guild.`; namespace yours by feature. A write that fails is kept in memory for the page load.
- `getPlatformInfo()` returns `{ platform: 'web' | 'pwa' | 'electron' | 'capacitor', os, isNativeShell,
  isStandalone, isTouch }`. `<html>` carries `data-platform` and `data-os` for CSS.
- `useDocumentTitle(title)` and `cn(...)`. `cn` merges Tailwind conflicts so the last class wins, which is what
  makes `className` overrides on `@/ui` components reliable: `<PageHeader className="mb-4" />`.

### The UI kit (`import { ... } from '@/ui'`)

Build screens from these and do not restyle them per feature; pass `className` for layout tweaks.

| Group | Exports |
| --- | --- |
| Actions | `Button` (`variant`: primary, secondary, ghost, accent, danger, inverse, link; `size`: sm, md, lg; `loading`, `icon`, `iconRight`, `fullWidth`; a `<button>`, a router link with `to`, an anchor with `href`), `IconButton` (`label` required, `icon`, `variant`, `size`, `loading`, `badge`) |
| Forms | `Field` (`label`, `hint`, `error`, `required`, `optional`, `labelAction`, `hideLabel`), `Input` (`leading`, `trailing`), `PasswordInput`, `Textarea`, `Select` (`options`, `placeholder`), `Checkbox`, `Switch` (`trailing`), `RadioGroup` (`variant`: list or cards, `columns`), `SegmentedControl`, `useFieldControl`, `CONTROL_CLASSES` |
| Surfaces | `Card` (`variant`: surface, raised, outline, sunken, brand, inverse; `padding`: none, sm, md, lg; `to`, `interactive`, `as`), `CardHeader` (`title`, `description`, `eyebrow`, `action`), `CardTitle`, `CardDescription`, `CardFooter`, `PageHeader` (`title`, `eyebrow`, `description`, `actions`, `back`), `Section` (`title`, `description`, `action`), `Divider`, `Kbd`, `VisuallyHidden`, `Logo`, `LogoMark`, `ThemeScope`, `Portal` |
| Data display | `Badge` (`tone`: neutral, brand, accent, success, warning, danger, info, gold; `variant`: soft, solid, outline; `dot`, `icon`), `CountBadge`, `Tag` (static, `selected` + `onSelectedChange`, `onClick`, `onRemove`), `Avatar` (`name`, `src`, `seed`, `size` xs to 2xl, `square`, `badge`), `AvatarGroup`, `avatarColor`, `ProgressBar`, `ProgressRing`, `RelativeTime`, `Markdown` (`compact`), `preloadMarkdown`, `Prose`, `CopyButton` |
| Navigation | `Tabs` + `TabList` + `Tab` + `TabPanel`, `NavTabs` (tabs that are routes), `Pagination`, `pageRange`, `LoadMore` |
| Overlays | `Dialog` (`size`), `Sheet` (`side`: bottom, right, left), `ConfirmDialog`, `DropdownMenu` + `DropdownMenuItem` / `Label` / `Separator` / `RadioGroup` / `RadioItem`, `Tooltip`, `ToastProvider`, `useToast` |
| States | `Alert` (`tone`, `title`, `actions`, `onDismiss`), `Spinner`, `PageLoader`, `Skeleton`, `SkeletonText`, `SkeletonGroup`, `EmptyState`, `ErrorState`, `UpgradePrompt` |
| Formatting | `formatNumber`, `formatCompactNumber`, `formatPercent`, `formatMoney`, `formatDuration`, `formatDate`, `formatTime`, `formatDateTime`, `formatRelativeTime`, `formatShortRelativeTime`, `pluralize`, `initialsOf`, `cn` |

The shape of a data view (loading, error, empty, content):

```tsx
const query = useInfiniteQuery({ /* ... Page<T> from the API ... */ });
if (query.isPending) return <SkeletonGroup label="Loading posts"><SkeletonText lines={4} /></SkeletonGroup>;
if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
if (items.length === 0) return <EmptyState icon={Inbox} title="No posts yet" description="Be the first to share a win." action={{ label: 'Write a post', onClick: compose }} />;
return (
  <>
    {items.map(/* ... */)}
    <LoadMore hasMore={query.hasNextPage} loading={query.isFetchingNextPage} onLoadMore={() => void query.fetchNextPage()} />
  </>
);
```

Overlays and feedback:

```tsx
const toast = useToast();
toast.success('Lesson saved');
toast.error('Could not publish', errorMessage(error));
toast({ title: 'Post deleted', action: { label: 'Undo', onClick: restore } });

<Dialog open={open} onClose={() => setOpen(false)} title="New post"
        footer={<><Button variant="ghost" onClick={close}>Cancel</Button><Button onClick={save}>Publish</Button></>}>
  <Field label="Title"><Input data-autofocus="" /></Field>
</Dialog>

<DropdownMenu trigger={<IconButton icon={Ellipsis} label="Post actions" />} align="end">
  <DropdownMenuItem icon={Pencil} onSelect={edit}>Edit</DropdownMenuItem>
  <DropdownMenuSeparator />
  <DropdownMenuItem icon={Trash2} danger onSelect={remove}>Delete</DropdownMenuItem>
</DropdownMenu>
```

- `Dialog` is a centred modal on large screens and a bottom sheet on phones; use `Sheet` for filters and pickers.
  Both trap focus, close on Escape and an overlay click (unless `dismissable={false}`), lock page scroll and
  return focus to the trigger. Initial focus: `initialFocusRef`, else `[data-autofocus]`, else the first control.
- `Markdown` never renders raw HTML, opens external links in a new tab with `rel="noopener noreferrer nofollow"`,
  routes in-app links (`/learn/...`) through the router, and gives code blocks a copy button. Its parser is a
  separate chunk: call `preloadMarkdown()` from a page that is about to show Markdown to avoid the placeholder.
- Controls are 44px tall below the `sm` breakpoint. Small interactive elements get the `touch-target` utility,
  which extends the hit area to 44px without changing the visual size.
- Icons come from `lucide-react`; pass the component (`icon={Plus}`), not an element.

### Design tokens (`src/styles/tokens.css`, `src/styles/index.css`)

The identity: warm paper neutrals and deep ink, the brand indigo (`BRAND.themeColor`, `#4f46e5`) for action, an
ember accent for energy (streaks, highlights), gold for paid plans and XP. Display type is Fraunces (serif),
text is Instrument Sans, code is JetBrains Mono; all three are bundled, nothing loads from a CDN.

- Themes switch with `data-theme="light" | "dark"` on `<html>` (set before first paint by `/theme-init.js`).
  Components never branch on the theme: use the semantic colour utilities. The default Tailwind palette is
  removed on purpose, so `bg-blue-500` does not exist. `dark:` follows the app theme, not the OS.
- Colour utilities (`bg-*`, `text-*`, `border-*`, `ring-*`, with opacity as `bg-fg/7`):
  - surfaces `canvas` (page), `wash` (sidebar, footers), `surface` (cards), `raised` (menus, dialogs), `sunken`,
    `inverse` with `on-inverse`
  - text `fg`, `muted`, `faint`; lines `line`, `line-strong`
  - `brand`, `brand-hover`, `brand-active`, `on-brand`, `brand-soft`, `brand-text`
  - `accent`, `accent-hover`, `on-accent`, `accent-soft`, `accent-text`
  - `success`, `warning`, `danger`, `info`, `gold`, each with `-soft` and `-text` (and `on-success`, `on-warning`,
    `on-danger`); pair `bg-*-soft` with `text-*-text` for tinted blocks
  - `viz-1` to `viz-6` for charts, `ring`, `overlay`
- Type scale utilities: `text-display` (hero), `text-title` (page h1), `text-heading` (cards, sections),
  `text-subheading`, `text-body`, `text-caption`, `text-eyebrow` (small caps label, usually with
  `text-accent-text`). `font-display`, `font-sans`, `font-mono` select a family. `mark-ember` puts an ember
  marker stroke under one emphasised word of a display heading.
- Radii `rounded-xs` 4px, `sm` 6px, `md` 10px, `lg` 14px (controls), `xl` 20px (cards), `2xl` 28px (dialogs),
  `full` (buttons, chips). Elevation `shadow-xs`, `shadow-md`, `shadow-lg`, `shadow-xl`.
- Motion: `duration-(--duration-fast)` 120ms, `--duration-base` 200ms, `--duration-slow` 320ms, easings
  `ease-standard` and `ease-emphasis`, animations `animate-fade-in`, `animate-pop-in`, `animate-rise-in`,
  `animate-sheet-up`, `animate-shimmer`. All animation collapses under `prefers-reduced-motion`.
- Spacing is the Tailwind scale. Layout variables: `--page-gutter`, `--page-max` (72rem), `--shell-sidebar-w`,
  `--shell-topbar-h`, `--shell-tabbar-h`, `--shell-bottom` (room taken by the tab bar), `--shell-content-h`
  (height between the bars) and the safe-area insets `--safe-top|right|bottom|left`. Utilities:
  `page-container`, `touch-target`, `scrollbar-none`.
- Breakpoints are Tailwind's; the shell switches from bottom tabs to the sidebar at `lg` (64rem). Design for
  360px first.

### Tests

`vitest` + Testing Library + jsdom; files are `src/**/*.test.ts(x)`. Helpers in `@/test/utils.tsx`:

```tsx
import { fail, makeConfig, makeUser, mockApi, ok, renderApp, requestsTo } from '@/test/utils.tsx';

const fetchMock = mockApi({
  'GET /api/auth/me': ok(makeUser({ tier: 'pro' })),          // the AuthProvider asks for this on mount
  'GET /api/config': ok(makeConfig({ inviteOnly: true })),
  'POST /api/auth/login': fail(401, 'unauthorized', 'Incorrect email or password'),
  'POST /api/community/posts': ({ body }) => ok({ id: 'p1', ...(body as object) }),
});
const { router } = renderApp(<LoginPage />, { path: '/login', routes: [{ path: '/home', element: <p>home page</p> }] });
await userEvent.type(await screen.findByLabelText('Email'), 'ada@example.com');
expect(requestsTo(fetchMock, 'POST /api/auth/login')[0]?.body).toEqual({ /* ... */ });
```

- `mockApi` keys are `"METHOD /path"` without the query string; anything unmatched answers 404 `not_found`.
- `renderApp(ui, { path, route, routes })` mounts the element in the real providers (query client, theme,
  toasts, auth without realtime) and a memory router; pass `route: '/learn/:trackId'` when the page reads params.
- `eventStream(chunks)` builds a `text/event-stream` response for streaming endpoints.
- Never depend on the real lesson library or a running server in unit tests.

### Build and run

- `npm run dev -w @guild/web` serves on 5173 and proxies `/api` to `http://localhost:8787` (override with
  `GUILD_API_TARGET`); event streams pass through unbuffered.
- `npx vite build` (in `apps/web`) writes `dist/`, which the server hosts. Vendor code is split into long-lived
  `react` and `data` chunks; every page is its own chunk.
- `/dev/ui` exists in development, or in a build made with `VITE_ENABLE_UI_GALLERY=true`. It is not in normal
  production builds.
- `VITE_API_URL` sets the API origin for native shells and split deployments.

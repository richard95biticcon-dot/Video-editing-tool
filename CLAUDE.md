# Marketers Guild

A membership community and learning platform for people who love marketing: a library of ~1,900 lessons across
48 tracks, a social community, gamified progress, and an AI coach that runs on connectable Claude API credits.
One codebase serves the browser, installable mobile (PWA + Capacitor shells) and a desktop app (Electron, in a community and a local edition).

The product name is a working title — it is defined once in `packages/shared/src/brand.ts`.

## Layout

```
apps/server     Hono API on Node 22 + built-in SQLite (node:sqlite). Also serves the built web app.
apps/web        React + Vite + Tailwind single-page app (responsive, installable PWA).
apps/desktop    Electron shell. Community edition (default): a window onto a hosted server. Local edition: runs the server locally.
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
  cross-feature imports are the **slot components** below.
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

What exists in `apps/server` today, checked by the server's test suite and by running the built bundle. Every
example is taken from code that runs in the tests:

- `apps/server/test/module-example.test.ts` — a complete module (migrations, routes, guards, events, realtime,
  settings, stats, seed) with its tests. Read it once before you start.
- `apps/server/test/extension-points.test.ts` — one small test per extension point. If one fails, the core is
  broken: fix the core, not the test.

### Files and rules

```
apps/server/src/app.ts            createApp(options) -> { app, ctx, close }            core, do not edit
apps/server/src/main.ts           startServer(options), signals, .env                  core, do not edit
apps/server/src/core/**           everything below                                     core, do not edit
apps/server/src/core/index.ts     the ONE import path for modules
apps/server/src/modules/index.ts  registry: learning, community, messaging, gamification, ai, billing, admin
apps/server/src/modules/<name>/   YOURS: index.ts (default export) plus any other files and *.test.ts
apps/server/src/testing.ts        createTestApp(), FIXTURE, TEST_PASSWORD
apps/server/test/fixtures/content the fixture library for tests: 2 tracks, 6 valid lessons, 1 broken file
packages/shared/src/<feature>.ts  YOUR contract (types + zod schemas), imported as '@guild/shared/<feature>'
```

- All seven modules are implemented. A new module is a new directory plus one line in the registry.
- Import core things only from `'../../core/index.ts'` (relative imports carry the `.ts` extension) and
  contracts from `'@guild/shared'` / `'@guild/shared/<feature>'`. Never import another module's directory.
- Namespacing: routes under `/api/<name>/...` (a short alias such as `/api/tracks` is fine for your own
  resource), tables prefixed with the module name where a clash is possible, realtime types `<name>.<event>`,
  setting keys and rate limit names `<name>.<what>`, one stats group called `<name>`.
- New npm packages must be pure JavaScript: `build.mjs` bundles everything into `dist/server.mjs` and fails if
  a package cannot be bundled. `@anthropic-ai/sdk` is installed and bundles.

```bash
npx tsc --noEmit -p apps/server                         # typecheck (from the repo root)
cd apps/server && npx vitest run                        # all server tests
cd apps/server && npx vitest run src/modules/learning   # one module's tests
node apps/server/build.mjs                              # bundle to apps/server/dist/server.mjs
npm run seed                                            # demo members + every module's seed (never in production)
```

### A module

```ts
// apps/server/src/modules/bookmarks/index.ts
import { type Page, canAccessLesson, requiredTierForLesson } from '@guild/shared';
import { z } from 'zod';
import {
  type Ctx, AppError, PageQuerySchema, authUser, decodeCursor, defineModule, newId, nowIso, ok,
  parseBody, parseQuery, requireAuth, requireRole, requireTier, toPage,
} from '../../core/index.ts';

export default defineModule({
  name: 'bookmarks',                    // lowercase letters and digits, unique
  migrations: [/* "How to add a migration" */],
  register(app, ctx) {                  // synchronous; called once, after ALL migrations have run
    const { db, bus, content, realtime, users } = ctx;
    const log = ctx.log.child('bookmarks');
    /* routes, bus.on(...), ctx.stats.register(...), ctx.features.set(...), ctx.registrationGuards.push(...) */
  },
  seed(ctx) {/* optional demo data, "How to add seed data" */},
});
```

Start-up order: core migrations, each module's migrations in registry order, core routes, each module's
`register` in registry order, static hosting. A bad migration or a `register` that throws stops the server with
a message naming the module, so do nothing in `register` beyond SQL and wiring.

### ctx

| Member | What it is |
| --- | --- |
| `ctx.db` | SQLite: `get<T>(sql, ...params)` first row or `undefined`, `all<T>` every row, `run` → `{ changes, lastInsertRowid }`, `exec(sql)` for DDL, `transaction(() => T)`, `raw` (the `DatabaseSync`). |
| `ctx.users` | Members: lookups, API shapes, updates, tier and AI credits (below). |
| `ctx.auth` | `createUser(input)` (what registration does, emits `user.registered`), `createSession(userId, meta?)` → `{ token, session }`, `resolveToken`, `revokeSession(id)`, `revokeSessions(userId, exceptSessionId?)`, `verifyPassword(userId, password)`, `setPassword(userId, password, keepSessionId?)`. |
| `ctx.bus` | Typed domain events: `on(event, handler)` → unsubscribe, `emit(event, payload)`, `settled()`. |
| `ctx.realtime` | `publish(userId, message)`, `publishMany(userIds, message)`, `broadcast(message, filter?)`, `isOnline(userId)`, `onlineUserIds()`, `connectionCount()`, `disconnect(userId)`, `disconnectAll()`. A message is `{ type, data }`. |
| `ctx.content` | The validated lesson library in memory (below). |
| `ctx.settings` | JSON key/value store in the database: `get<T>(key, fallback?)`, `set`, `delete`, `has`, and `define(key, zodSchema, fallback)` → `{ key, get(), set(value), reset() }`. |
| `ctx.secrets` | `encrypt(plaintext)` / `decrypt(sealed)` / `tryDecrypt(sealed)` (AES-256-GCM keyed from `APP_SECRET`), `mask(secret)` → `"sk-ant-…6789"`, `sign(value)` / `verify(value, signature)` (HMAC). |
| `ctx.features` | Flags in `GET /api/config`: `set('ai' \| 'billing', boolean \| (() => boolean))`, `get(name)`, `all()`. Both are `false` until a module sets them. |
| `ctx.registration` | `mode()` → `'open' \| 'invite' \| 'closed'`, `setMode(mode \| null)` (an admin override kept in settings; `null` returns to the configured default), `guards`. |
| `ctx.registrationGuards` | The same array as `ctx.registration.guards`. |
| `ctx.stats` | `register(group, () => Record<string, number>)` (a taken name throws), `collect()`, `names()`. The core registers `members` and `library`. |
| `ctx.rateLimit(options)` | Middleware: `{ name, limit, windowMs, key?, message? }`, keyed by member id, or by client address when signed out. |
| `ctx.rateLimiter(options)` | The limiter without the middleware: `{ name, limit, windowMs }` → `{ take(key), reset(key) }`; `take` returns `{ allowed, remaining, retryAfterSeconds }`; refuse with `throw rateLimited(decision, message?)`. |
| `ctx.csp` | `allow(directive, ...sources)` extends the web app's Content-Security-Policy, e.g. `ctx.csp.allow('script-src', 'https://js.stripe.com')`. |
| `ctx.log` | `debug / info / warn / error(message, fields?)`, `child(scope)`. Pass errors as `{ error: err }`. Never log secrets. |
| `ctx.config` | Resolved configuration (`Config` in `core/config.ts`): `env`, `isProduction`, `version`, `publicUrl`, `dataDir`, `contentDir`, `registration`, `adminEmail`, `anthropicApiKey` (`string \| null`), `stripe` (`secretKey`, `webhookSecret`, `publishableKey`, `prices.{proMonthly,proYearly,eliteMonthly,eliteYearly}`, each `string \| null`), `standalone`, and the rest. `appSecret` is in there: never log or return it. |
| `ctx.onClose(hook)` | Cleanup when the app closes. Every `setInterval` you start needs one and should be `.unref()`ed. |

Rate limit names are unique per app (defining one twice throws): create each limiter once inside `register`,
never per request. Limits live in memory, and are off in tests unless you pass `createTestApp({ rateLimits: true })`.

Database rules:

- Parameters are positional (`?`) or one object of named parameters (`:name` in SQL, `{ name }` in the object).
  A key the statement does not use is an error; a named parameter missing from the object is bound as `NULL`.
  Booleans are stored as `0/1`, `undefined` as `NULL`.
- `node:sqlite` is synchronous. **Never `await` inside `db.transaction`** (a callback that returns a promise
  throws): do the async work first (an API call, password hashing), then write. Nested calls are savepoints.
- WAL mode, foreign keys on, 5 s busy timeout. FTS5 is available.
- Columns are `snake_case`, API fields `camelCase`: map rows explicitly. Timestamps are ISO-8601 UTC strings
  from `nowIso()` / `isoFromNow(ms)`.
- Ids are `newId()`: 26 lowercase characters, sortable by creation time and strictly increasing within the
  process, so `ORDER BY id DESC` is "newest first" and an id is a good cursor. `newId(timestampMs)` backdates an
  id (seeding history). For tokens use `randomToken(bytes?)` and store only `sha256Hex(token)`.
- Reference members with `user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE`. Read member data
  through `ctx.users`; never `SELECT * FROM users` (it holds the password hash). In a join, select the columns
  you need by name (`USER_COLUMNS` lists the safe ones). Do not alter `users`, `sessions` or `settings`.

### How to add a migration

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

- The id is `<module name>-<3 digits>-<kebab-name>`; give exactly one of `sql` (one or more statements) or
  `up(db)`. Anything else stops start-up with a message.
- Each migration runs once, in its own transaction, in array order, and is recorded in `_migrations`. A failing
  one is rolled back and stops start-up with its id in the message.
- Editing a migration that was already applied changes nothing (the server logs a warning): append a new one.
  While developing, delete `data/` to start from an empty database.

### How to add a route

Every `/api` response is the envelope. Return `ok(c, data, status?)`; throw `AppError` for every expected
failure. The session is already resolved for every `/api` request. Unknown paths, malformed JSON, oversized
bodies and unexpected errors become envelopes by themselves (unexpected errors are logged and answered with
`internal`, without details).

```ts
const CreateBookmarkSchema = z.object({          // in a real module: packages/shared/src/bookmarks.ts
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

// A list with cursor pagination: Page<T> from '@guild/shared'; ?limit= is 1-100, default 20.
app.get('/api/bookmarks', requireAuth, (c) => {
  const me = authUser(c);
  const query = parseQuery(c, PageQuerySchema);
  const before = decodeCursor(query.cursor, z.object({ id: z.string() }))?.id ?? null;
  // Ids sort by creation time, so "newest first" is ORDER BY id DESC. Fetch one extra row to learn if there is more.
  const rows = db.all<BookmarkRow>(
    `SELECT id, user_id, lesson_id, note, created_at FROM bookmarks
      WHERE user_id = ? AND (? IS NULL OR id < ?)
      ORDER BY id DESC LIMIT ?`,
    me.id, before, before, query.limit + 1,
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

- Validation: `parseBody(c, schema)` (async; an empty body reads as `{}`), `parseQuery(c, schema)` (repeated keys
  arrive as arrays; extend `PageQuerySchema` with your filters and use `z.coerce` for numbers),
  `parseParams(c, schema)`, `validate(schema, value)`, `readJson(c)` (the raw body). A failure is a
  `bad_request` whose `details` is `{ path, message, code }[]`, one entry per field; the web forms show them
  next to the fields, so give your schemas messages a member can read (`z.string().min(1, 'Enter a title')`).
- A sub-app works too: `const sub = new Hono<AppEnv>(); ...; app.route('/api/<name>', sub)`.
- Applied to every route already: bodies up to 1 MB (`BODY_LIMIT_BYTES`), compression, CORS with credentials
  for `PUBLIC_URL`, `CORS_ORIGINS`, the native shells (`capacitor://localhost`, `http://localhost`,
  `https://localhost`, `app://guild`) and, outside production, the Vite dev server; `Cache-Control: no-store`
  unless you set your own; nosniff, referrer policy and frame-ancestors headers.

Errors and their HTTP status. Messages are shown to members: write them as plain sentences.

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

`new AppError(code, message, details?, headers?)` is the general form.

A streamed answer authorizes and validates first, then streams. Compression skips event streams and the
security headers still apply. Once the stream has started the status is already 200: report a late failure as
a final `event: error` with `{ code, message }` (the web client throws it as an `ApiError`), not by throwing.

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

### How to guard a route

```ts
app.get('/api/probe/private', requireAuth, (c) => ok(c, { id: authUser(c).id }));
app.get('/api/probe/open', optionalAuth, (c) => ok(c, { viewer: maybeUser(c)?.handle ?? null }));
app.get('/api/probe/moderators', requireRole('moderator'), (c) => ok(c, { role: authUser(c).role }));
app.get('/api/probe/pro', requireTier('pro'), (c) => ok(c, { tier: authUser(c).tier }));
```

- `requireAuth` → 401 `unauthorized` for visitors. `requireRole(role)` → 401, or 403 `forbidden` below the role
  (`member < moderator < admin`). `requireTier(tier)` → 401, or 402 `upgrade_required` with
  `details: { requiredTier }` below the tier (`free < pro < elite`). Both include `requireAuth`.
- In a handler: `authUser(c)` is the signed-in `User` (throws `unauthorized`), `maybeUser(c)` is `User | null`,
  `c.get('session')` is `{ id, userId, via: 'cookie' | 'bearer', expiresAt } | null`, `c.get('clientIp')` is the
  client address. `optionalAuth` only documents that visitors are welcome.
- Lesson access is decided only by `canAccessLesson(tier, lesson)` / `requiredTierForLesson(lesson)` from
  `@guild/shared`, as in the route above.
- A session is one token: browsers send it as the httpOnly cookie `guild_session`, native shells as
  `Authorization: Bearer <token>` (the bearer token wins when both are sent). Sessions last 30 days and roll
  forward while they are used. Suspended members are rejected everywhere and their streams are closed.
- CSRF is handled for you: a cookie-authenticated `POST/PUT/PATCH/DELETE` must carry the `X-Guild-Client`
  header (the web client always sends it), and any mutation whose `Origin` is neither an allowed origin nor the
  request's own host is refused with 403. Bearer requests are exempt. So never change state in a `GET`.
- A webhook from another service (no cookie, no `Origin`) passes those rules: verify its signature yourself
  from the raw body (`await c.req.text()`).

### Members: ctx.users

`User` is the server-side member (`id, email, handle, name, headline, bio, avatarUrl, role, tier, xp, level, streak,
onboarded, business, settings, aiCredits, status, createdAt, updatedAt, lastSeenAt`). It never carries the password
hash, but it does carry the email: **convert before returning it** — `users.toPublic(user)` (`PublicUser`) for
anyone, `users.toMe(user)` (`Me`) only for the member themself.

```ts
users.getById(id) / getByHandle(handle) / getByEmail(email)   // User | null
users.getMany(ids)            // Map<id, User>        one query for a whole list
users.publicByIds(ids)        // Map<id, PublicUser>  attach authors to a list
users.count()
users.update(id, patch)       // name, handle, headline, bio, avatarUrl, onboarded, business, settings (merged),
                              // role, status, xp, level, streak -> User
users.adjustCredits(id, delta)                   // atomic; returns the new balance
users.setCredits(id, amount)                     // exact balance (monthly renewal, admin correction)
users.setTier(id, tier, { source, aiCredits? })  // tier (+ credits) in one transaction; emits tier.changed
users.suggestHandle(seed) / isHandleAvailable(handle, exceptUserId?) / touch(id)
```

- Spending AI credits is `users.adjustCredits(userId, -cost)`; do not catch its error: overspending throws
  `insufficient_credits` (402, details `{ balance, required }`) and changes nothing.
- Gamification state (`xp`, `level`, `streak`) is stored with `users.update`. `update(id, { status: 'suspended' })`
  also ends the member's sessions and streams. Setting `onboarded` to true for the first time emits
  `user.onboarded`.
- Every change made through `update`, `adjustCredits`, `setCredits` or `setTier` pushes the realtime message
  `{ type: 'me.updated', data: {} }` to that member, and the web app answers by refetching `GET /api/auth/me`.
  So the tier, credits and XP on screen follow the server without any module doing anything.
- `ctx.auth.createUser({ email, password, name, handle?, role?, tier?, aiCredits?, onboarded?, headline?, bio?,
  avatarUrl?, business?, settings? })` creates a member exactly like registration does.
- Registration rules: the founding account becomes `admin` on the `elite` tier with that plan's AI credits;
  everyone else starts as a `free` `member` with `planFor('free').monthlyAiCredits`. In development, in tests and
  in a single-user install the founder is the first account ever created (and the account registered with
  `ADMIN_EMAIL`). On a hosted production server it is, while there is no admin, the account registered with
  `ADMIN_EMAIL`, or without that setting the one created with the one-time setup code the server prints to its
  log (`RegisterSchema.setupCode`; `PublicConfig.setupRequired` tells the form). The founder can always
  register, whatever the mode.
- A member can close their own account (`DELETE /api/me`, `users.close(id)`): the row stays with the status
  `deleted`, the name "Deleted member" and no personal data, and the core emits `user.deleted`. Treat every
  status other than `active` as "not a member any more"; a closed account cannot be changed or reinstated.

Core endpoints (implemented; do not redefine them):

| Endpoint | Auth | Result |
| --- | --- | --- |
| `POST /api/auth/register` (`RegisterSchema`) | none | 201 `AuthResult`; sets the cookie |
| `POST /api/auth/login` (`LoginSchema`) | none | `AuthResult`; 401 for wrong credentials, 403 when suspended |
| `POST /api/auth/logout` | any | `{}` |
| `GET /api/auth/me` | member | `Me` |
| `PATCH /api/me` (`UpdateMeSchema`) | member | `Me`; `business` and `settings` are merged key by key |
| `POST /api/me/password` (`ChangePasswordSchema`) | member | `{}`; ends the member's other sessions |
| `DELETE /api/me` (`CloseAccountSchema`) | member | `{}`; closes and anonymises the account, emits `user.deleted` |
| `POST /api/users/:userId/password-reset` | admin | `PasswordResetLink`: a one-time link, valid for 24 hours |
| `PATCH /api/users/:userId/email` (`ChangeEmailSchema`) | admin | `PublicUser` |
| `GET /api/auth/reset/:token`, `POST /api/auth/reset` (`ResetPasswordSchema`) | none | `{ valid }`; `{}` and every session of the member ends |
| `GET /api/site`, `PUT /api/site` (`UpdateSiteSchema`) | admin | `SiteSettings`: support address, Terms and Privacy as Markdown |
| `GET /api/legal/:doc` (`terms`, `privacy`) | none | `LegalDocument`; 404 until the operator publishes it |
| `GET /api/users/:handle` | member | `PublicUser`; 404 for unknown or suspended members |
| `GET /api/config` | none | `PublicConfig` |
| `GET /api/catalog` | none | `Catalog` (clients may cache it for 60 s) |
| `GET /api/health` | none | `{ status: 'ok', version, lessons }` |
| `GET /api/stream` | member | server-sent events of `RealtimeMessage` |

### How to subscribe to an event, and emit one

Modules never import each other; they announce facts on the bus and react to them. Names and payloads are
`DomainEvents` in `packages/shared/src/events.ts` (add yours there if it is missing; additions only).

```ts
// Handlers may be async. A handler that throws or rejects is logged; the emitter and the other handlers carry on.
bus.on('lesson.completed', ({ userId, lessonId }) => {
  const removed = db.run('DELETE FROM bookmarks WHERE user_id = ? AND lesson_id = ?', userId, lessonId);
  if (removed.changes > 0) {
    log.debug('bookmark cleared by completion', { userId, lessonId });
    realtime.publish(userId, { type: 'bookmark.removed', data: { lessonId } });
  }
});

bus.emit('lesson.completed', { userId, lessonId, trackId, firstTime: true });   // the payload is type-checked
```

- `emit` calls the handlers immediately, in subscription order; synchronous handlers have finished when it
  returns. In a test, `await t.settled()` waits for the asynchronous ones.
- Emit **after** your own write is committed (outside `db.transaction`), so subscribers read the new state.
- The core emits `user.registered`, `user.onboarded`, `user.deleted` and `tier.changed`. Every other event in `DomainEvents`
  belongs to the module its name points at. Two are open to any module: `admin.action` (a staff action for the
  audit log, recorded by admin) and `credits.adjusted` (an AI credit balance changed outside the AI module,
  recorded in the member's credit ledger by ai). Emit `credits.adjusted` whenever you call `users.setCredits` /
  `adjustCredits` yourself.
- **A plan change never writes AI credits.** Call `users.setTier(id, tier, { source })` without `aiCredits`: the
  AI module hears `tier.changed`, adds what the new plan is worth (it remembers what the month already gave the
  member) and writes the ledger line. Its handler has run when `setTier` returns, so re-read the member before
  you answer with their balance.

### Contracts between modules

These endpoints are called by another feature's web code, so their paths and shapes are fixed:

| Endpoint | Owner | Used by |
| --- | --- | --- |
| `GET /api/search/lessons?q=`, `GET /api/search/community?q=` → `SearchHit[]` | learning, community | the search page (learning) |
| `GET /api/posts?lessonId=` → `Page<Post>` (locked like the lesson) | community | the lesson discussion |
| `GET /api/posts/:id`, `DELETE /api/posts/:id`, `GET /api/comments/:id`, `DELETE /api/comments/:id` | community | the moderation queue (admin) |
| `POST /api/reports` | admin | the report dialog (community) |
| `GET /api/users/:userId/learning-stats`, `GET /api/users/:userId/badges` | learning, gamification | the profile page (community) |

`apps/server/test/integration.test.ts` runs these seams, and the event chains between modules, with the whole
registry loaded. `e2e/` runs the same journeys in a browser against the production build.

### How to send a realtime message

```ts
realtime.publish(userId, { type: 'bookmark.created', data: bookmark });            // every tab and device of one member
realtime.publishMany(recipientIds, { type: 'message.new', data: { conversationId } });
realtime.broadcast({ type: 'announcement.new', data: { title } });                  // everyone who is connected
realtime.broadcast({ type: 'staff.only', data: {} }, (userId) => staffIds.has(userId));
```

- Types are `<module>.<event>`; the web subscribes by exact type or by namespace (`'message.*'`). The core's
  own types are `stream.ready` (first message of every stream) and `me.updated`.
- Offline members simply miss a message, so realtime is a hint to refetch, never the only copy of the data.
- `GET /api/stream` sends a comment heartbeat every 25 s and keeps at most 4 streams per member: the oldest is
  closed after a final `stream.replaced` message, and that tab reconnects when the member returns to it. A stream
  ends with the session that opened it (sign-out, password change, revoked sessions).

### The lesson library: ctx.content

Only lessons that pass validation are in it. The library may be empty or partial, and it changes when
`reload()` runs: **read from `ctx.content` on every request and never keep lessons in module-level variables**
(use `content.revision` as a cache key, or `content.onReload(listener)`).

```ts
content.tracks        // LoadedTrack[]: id, title, category, tagline, scope, thinkers, curriculum | null,
                      //   planned (PlannedLesson[] from the curriculum), lessons (published LoadedLesson[])
content.lessons       // every published LoadedLesson, track by track, in reading order
content.categories    // { id, title }[]
content.getLesson(id) // id is "<track>/<slug>" -> LoadedLesson | undefined
content.getTrack(id)  // LoadedTrack | undefined
content.lessonsOfTrack(trackId)
content.totals        // { tracks, lessons, minutes }
content.problems      // { file, errors }[]: files that failed validation in the latest load
content.revision / content.loadedAt
content.catalog()     // the Catalog served by GET /api/catalog
content.reload()      // { ok, tracks, lessons, problems, error }; keeps the previous library if the read fails
content.reloadAsync() // the same, track by track without blocking the server: use this one in a request handler
content.onReload(listener) // -> unsubscribe
```

- A `LoadedLesson` has `id, track, slug, title, module, order, level, summary, objectives, buildsOn, tags, updated,
  minutes, wordCount, markdown` (the body without the quiz) and `quiz` (`{ question, options, answer, why }[]`;
  `answer` is the index of the correct option). Never send `answer` or `why` to a client before it has answered.
- A `PlannedLesson` (`slug, title, level, objective, baseline, upgrade, module, order`) is a lesson the
  curriculum plans; its id would be `<track>/<slug>`. It is published only if it is also in `lessons`.
- A lesson a member has progress on can disappear after a reload: handle `getLesson(...) === undefined`.
- `CONTENT_WATCH=true` reloads automatically while lessons are being written.

### How to add a setting, a secret, a feature flag, a stat, a registration guard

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
- `ctx.stats.collect()` returns `{ [group]: { [counter]: number } }` (this is what an admin overview reads). A
  provider that throws contributes `{}` and is logged.

### How to add seed data

```ts
seed(ctx) {
  const first = ctx.content.lessons[0];
  if (!first) return;                                     // the library may be empty
  for (const user of ctx.db.all<{ id: string }>('SELECT id FROM users ORDER BY id LIMIT 3')) {
    ctx.db.run(
      'INSERT OR IGNORE INTO bookmarks (id, user_id, lesson_id, note, created_at) VALUES (?, ?, ?, ?, ?)',
      newId(), user.id, first.id, 'Start here', nowIso(),
    );
  }
},
```

`npm run seed` creates six demo members first (admin, moderator, two pro, two free; the list and the shared
password are in `apps/server/src/seed.ts`), then calls every module's `seed(ctx)` in registry order. A seed may
be async and **must be safe to run twice**. It refuses to run in production.

### How to write a test

Tests are vitest files named `*.test.ts` under `apps/server/src/**` (next to your module) or `apps/server/test/`.
Each test app has its own temporary database and the fixture library, never the real `content/`.

```ts
import type { Page } from '@guild/shared';
import type { Bookmark } from '@guild/shared/bookmarks';
import { afterEach, beforeEach, expect, it } from 'vitest';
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

it('pushes realtime messages to the member', async () => {
  const ada = await t.signUp();
  const inbox = await ada.listen();

  await ada.post('/api/bookmarks', { lessonId: FIXTURE.freeLesson, note: 'Reread this' });
  expect(await inbox.next<Bookmark>('bookmark.created')).toMatchObject({ data: { lessonId: FIXTURE.freeLesson, note: 'Reread this' } });
});
```

- `createTestApp(options?)` returns `{ app, ctx, close, anon, signUp, client, settled, dataDir }`. Options are any
  `createApp` option (`registration`, `adminEmail`, `anthropicApiKey`, `stripe`, `rateLimits`, `bodyLimitBytes`,
  `appSecret`, `logLevel`, `logSink`, ...) plus `modules` and `writableContent` (copies the fixture library to a
  temporary directory so the test can add or break files and call `t.ctx.content.reload()`).
- **Pass `modules: [yourModule]`**: you then depend only on the core, not on the other teams' modules being
  finished. Simulate another module by emitting its events (`t.ctx.bus.emit(...)`, then `await t.settled()`).
  Plain `createTestApp()` loads the whole registry.
- `await t.signUp({ email?, password?, name?, handle?, role?, tier?, aiCredits?, onboarded? })` creates a member
  directly (no HTTP, no rate limit) and returns a client signed in with a bearer token. Defaults: role `member`
  (even for the first member), tier `free`, `onboarded: true`, the plan's credits. The member has `id`, `email`,
  `handle`, `password`, `token`, `me`, `fresh()` (reload from the database), `update({ tier, role, status,
  aiCredits, xp, ... })`, `listen()` and `browser` — a second client that authenticates like the web app
  (cookie + `X-Guild-Client`).
- Clients (`t.anon`, a member, `member.browser`, `t.client(headers)`) have `get(path, { query?, headers? })`,
  `post / put / patch(path, body?, init?)`, `delete(path, init?)`, `request(method, path, init?)` and
  `raw(method, path, init?)` (the fetch `Response`, for streams and static files). A response has `status`,
  `headers`, `ok`, `body` (the envelope), `text`, `error` (`{ code, message, details? } | null`) and `data` (the
  payload; reading it throws a readable error when the request failed, so `res.data` doubles as an assertion).
- `await member.listen()` opens the member's realtime stream. `inbox.next()` resolves with the next message
  pushed to them and `inbox.next('bookmark.created')` with the next one of that type, skipping others (a member
  also receives `me.updated` whenever their record changes). It rejects after 2 s when nothing arrives.
- `FIXTURE`: `tracks` (`offers`, `email-marketing`), `lessons` (6 ids in library order), `freeLesson` (module 1),
  `proLesson` (module 2), `plannedOnlyLesson` (in the curriculum, not written), `quizAnswers` (`[1, 0, 3]`, the
  same in every fixture lesson) and `invalidFile`. `TEST_PASSWORD` is the default password. Do not edit the
  fixtures; a test that needs other content uses `writableContent`.
- In tests rate limits are off, logging is silent, scrypt is cheap and `publicUrl` is `http://localhost`. To
  assert on log lines pass `logLevel` and `logSink: (level, line) => ...`.
- Every module ships tests for its main flows **and** its authorization failures: 401 for a visitor, 403 for the
  wrong role, 402 for the wrong tier, 404 for another member's data.

### Configuration and running

- Options passed to `createApp(options)` win over environment variables, which win over defaults;
  `processEnv: {}` ignores the environment. The variables are documented in `.env.example`; `main.ts` loads `.env`
  from the repository root. Relative paths in `DATA_DIR`, `DATABASE_PATH`, `CONTENT_DIR` and `WEB_DIST` are
  resolved from the repository root.
- Defaults: `PORT=8787`, `HOST=0.0.0.0`, data in `<repo>/data`, content in `<repo>/content`, web build in
  `<repo>/apps/web/dist`, `REGISTRATION=open`. The built bundle defaults to production, where `APP_SECRET` (32+
  characters) is required; in development a secret is generated once and kept in `DATA_DIR/app-secret`.
- In production set `PUBLIC_URL` to the address members use: it is the origin allowed to make requests, and
  it decides whether session cookies are marked `Secure` (they are unless it is an `http://localhost` address).
- The server hosts the web build: files under `/assets/` are cached forever, `index.html`, `/sw.js` and the
  manifest are revalidated, and any other non-`/api` GET without a file extension falls back to `index.html`.
  Without a build it answers 503 with instructions.
- `startServer(options)` (exported by the bundle) resolves to `{ app, ctx, close, server, port, url, stop }` once
  the port is bound. With `{ port: 0, standalone: true, dataDir, contentDir, webDist }` it listens on a free port
  on `127.0.0.1`, keeps the generated secret in `dataDir` and leaves cookies without `Secure`: this is how a
  desktop shell embeds the server.

## Web conventions (as built)

What exists in `apps/web` today, covered by `npm test -w @guild/web` and checked in a real browser against the
real server at 360, 390 and 1440 px in both themes. Read this before writing a page. `/dev/ui` on the dev server
shows every component of the kit in both themes.

### Files and rules

```
apps/web/
  index.html, vite.config.ts      foundation. Manifest, theme colour and <title> are generated from BRAND.
  public/                         favicon, app icons, theme-init.js. The service worker (/sw.js) is built from
                                  src/platform/sw by the plugin in src/platform/tooling.
  src/main.tsx                    calls initPlatform() once, then renders <App />
  src/app/                        FOUNDATION, do not edit: App (providers), router, registry, feature contract,
                                  shell (sidebar, top bar, bottom tabs, /me hub), auth screens, /home, settings
                                  frame, error boundary, not-found page, StubPage, dev/UiGallery
  src/lib/                        FOUNDATION, do not edit: api, auth, realtime, config, query, platform,
                                  storage, theme, title, cn
  src/ui/                         FOUNDATION, do not edit: the design system (import from '@/ui')
  src/styles/                     tokens.css (design tokens) and index.css (Tailwind theme, type scale, prose)
  src/test/                       setup.ts and utils.tsx (mockApi, renderApp, makeUser ...)
  src/features/<name>/            YOURS: index.tsx (routes / publicRoutes / nav), pages/, widgets/, slot files
  src/platform/                   the platform team's: index.ts (initPlatform), InstallPrompt.tsx, the service
                                  worker (sw/), native shell glue (native.ts), build tooling (tooling/)
```

- Imports use the `@/` alias and always carry the file extension: `import { api } from '@/lib/api.ts'`.
- Every route below exists and is implemented. Keep a page's path and its default export when you change it; the
  same goes for every slot component. `StubPage` remains for a route that is added before its page is built.
- Features never import each other's files, except the slot components in the table near the top of this
  document.
- Every page renders exactly one `<h1>`: `PageHeader` does it; a page that is only a state uses
  `<EmptyState headingLevel={1} />`. Pages under `/settings` render none (the settings frame owns it).

Routes that exist, by feature (`src/features/<name>/pages/<File>.tsx`, unless noted):

| Feature | Routes |
| --- | --- |
| `onboarding` | public: `/` (LandingPage), `/pricing`, `/terms`, `/privacy`, `/guidelines`, `/sources`; app: `/welcome` (no shell), `/settings` (redirects to `/settings/profile`), `/settings/profile`, `/settings/account`, `/settings/appearance`, `/settings/learning` |
| `learning` | `/learn` (LibraryPage), `/learn/paths`, `/learn/:trackId`, `/learn/:trackId/:lessonSlug`, `/search`, `/saved` |
| `community` | `/community` (FeedPage), `/community/s/:spaceSlug`, `/community/post/:postId`, `/members`, `/u/:handle` (ProfilePage) |
| `messaging` | `/messages` (`?to=<handle>` starts a conversation), `/messages/:conversationId`, `/notifications`, `/events`, `/events/new`, `/events/:eventId`, `/events/:eventId/edit` |
| `gamification` | `/leaderboard`, `/achievements` |
| `ai` | `/coach`, `/coach/:conversationId`, `/tools`, `/tools/:toolId`, `/settings/ai` |
| `billing` | `/upgrade`, `/settings/billing` |
| `admin` | `/admin`, `/admin/*` (both AdminPage; moderators and admins only) |
| foundation | `/login`, `/register`, `/reset/:token` (password reset link), `/home`, `/me`, `/dev/ui` (development), `*` (not found) |

The foundation already links to these: the top bar search opens `/search?q=`, the avatar menu and `/me` open
`/u/<handle>` and `/settings`, the sidebar and `/me` link to `/upgrade` for free members, and `UpgradePrompt`
sends members to `/upgrade?plan=<tier>`.

### How to add a route and a nav item

`src/features/<name>/index.tsx` exports `routes`, and optionally `publicRoutes` and `nav`. `src/app/registry.ts`
lists the eight features and `src/app/router.tsx` composes them; neither needs editing.

```tsx
// src/features/learning/index.tsx (abridged)
import { Bookmark, LibraryBig } from 'lucide-react';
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

- A `FeatureRoute` is a React Router `RouteObject` with a typed `handle`. Paths are absolute. A page is a default
  export loaded with `lazyPage(() => import(...))`: its own chunk, with the shell's loading state and an error
  boundary that resets on navigation around it.
- `handle`:
  - `title?: string` — the document title ("<title> · <BRAND.name>") and the screen-reader announcement. A page
    whose title depends on data also calls `useDocumentTitle(lesson?.title)` from `@/lib/title.ts`.
  - `layout?: 'default' | 'wide' | 'full'` — `default` is a centred column (max 72rem, gutters, vertical
    padding); `wide` is full width with gutters; `full` has no padding at all (chat, lesson reader) and can size
    itself with `h-(--shell-content-h)`.
  - `hideTabBar?: boolean` — hides the bottom tab bar on small screens (a conversation, a quiz).
  - `chrome?: 'none'` — no shell at all (`/welcome`), or no public header and footer.
- Where a route renders is decided by its list and its path:
  - `publicRoutes` → inside `PublicLayout` (header, footer with the independence notice), signed in or not.
    Wrap a page in `<RedirectIfAuthenticated>` to send members to `/home` (the landing page does).
  - `routes` → inside `<RequireAuth><AppShell>`: `useMe()` is always safe there. A member who has not finished
    onboarding sees a "Finish setting up your account" notice above every page (except `layout: 'full'` ones)
    until `onboarded` is true.
  - `routes` under `/settings` → additionally inside `SettingsLayout` (the "Settings" `<h1>` and the tab row). A
    settings page renders only its own section, without a `PageHeader`.
  - `routes` under `/admin` → additionally inside `<RequireRole role="moderator">`.
- `NavItem` is `{ to, label, icon, group, order?, end?, minRole?, minTier?, badge? }`:
  - `group` is `'learn' | 'community' | 'coach' | 'progress' | 'manage' | 'settings'`. Items appear in the
    sidebar (large screens) and on the `/me` hub (phones), grouped and sorted by `order` (default 100). Items in
    the `settings` group become the tabs of `/settings` instead.
  - `end` highlights only on an exact match (a section index such as `/learn`).
  - `minRole` hides the item below that role; `minTier` shows it with a lock below that tier.
  - `badge` is a props-less component rendered at the end of the row (an unread count), inside an error boundary.
- The bottom tab bar is fixed: Home, Learn, Community, Coach, Me. Each tab stays highlighted for the path
  prefixes listed in `src/app/shell/BottomTabs.tsx`. `/me` is the foundation's hub for everything else.
- Slot components are rendered inside an error boundary and a Suspense boundary. A dashboard widget renders its
  own `<Card>` with a `<CardHeader title>` and its own loading, empty and error states.

### How to call the API (`src/lib/api.ts`)

`api` is the only fetch layer. Paths are relative to `/api`. A helper returns the envelope's `data` or throws
`ApiError`.

```ts
import { api, errorMessage, fieldErrors, isApiError, type ApiError } from '@/lib/api.ts';

const posts = await api.get<Page<Post>>('/community/posts', { query: { space: 'wins', cursor }, signal });
const post = await api.post<Post>('/community/posts', { title, body });
await api.patch<Post>(`/community/posts/${id}`, { title });    // also api.put, api.delete, api.request
const href = api.url('/learn/tracks', { category: 'offers' }); // absolute URL, honours the API origin
```

- Every request sends `X-Guild-Client: web`, `Accept: application/json` and `credentials: 'include'`. Plain
  bodies are sent as JSON; `FormData`, `Blob` and strings pass through. Query values that are `undefined`, `null`
  or `''` are skipped; arrays repeat the key.
- `ApiError` has `code` (the server's `ErrorCode`, or `'network'` / `'invalid_response'`), `message` (safe to
  show), `status` (0 when there was no response), `details` and `transient` (network and 5xx).
  `isApiError(error, 'conflict')` narrows; `errorMessage(error, fallback?)` gives a safe string for anything.
- `fieldErrors(error)` turns the server's `bad_request` issues and `conflict` field maps into
  `{ field: message }` (nested paths joined with dots). From `src/app/auth/RegisterPage.tsx`:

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
  {formError ? <Alert tone="danger">{formError}</Alert> : null}
  <Field label="Email" error={errors.email}><Input type="email" value={values.email} onChange={set('email')} /></Field>
  ```

- Data fetching is TanStack Query with the defaults in `src/lib/query.ts`: `staleTime` 30 s, two retries for
  network and 5xx failures only, none for 4xx or for mutations. Namespace query keys by feature
  (`['learning', 'track', trackId]`); the foundation's are `queryKeys.me`, `queryKeys.config`,
  `queryKeys.catalog`. Sign-out removes every cached query except the config and the catalog.

  ```ts
  // src/lib/config.ts, as shipped: useConfig() (GET /api/config) and useCatalog() (GET /api/catalog)
  export function useCatalog(): UseQueryResult<Catalog, ApiError> {
    return useQuery<Catalog, ApiError>({
      queryKey: queryKeys.catalog,
      queryFn: ({ signal }) => api.get<Catalog>('/catalog', { signal }),
      staleTime: 10 * 60_000,
    });
  }
  ```

- Streaming endpoints (server-sent events over `fetch`, so POST bodies and headers work):

  ```ts
  const controller = new AbortController();
  for await (const { event, data } of api.stream<{ text: string }>('/ai/chat', { body: { message }, signal: controller.signal })) {
    if (event === 'delta') append(data.text);
  }
  ```

  A refused request throws `ApiError` before the first event; an `event: error` frame whose data is
  `{ code, message }` throws mid-stream. `data` is parsed as JSON when it is JSON.
- Auth transport: browsers use the httpOnly session cookie. In a native shell (Electron, Capacitor), or when the
  API is on another origin, the token from `AuthResult` is kept in storage and sent as `Authorization: Bearer`.
  The API origin is `VITE_API_URL` at build time; a shell overrides it at runtime with
  `window.guildDesktop.apiUrl`, `window.__GUILD_API_URL__` or `setApiBase(url)`.
- A 401 on any path outside `/auth/*` signs the member out locally; the guards then redirect to `/login`.

### How to use auth (`src/lib/auth.tsx`)

```tsx
const { status, user, login, register, logout, refresh, updateMe, patchUser } = useAuth();
const me = useMe();                       // inside the shell: never null
const { hasTier, hasRole } = useAccess(); // non-rendering checks for locks and hidden actions

await updateMe({ onboarded: true });      // PATCH /api/me, then the cached member is replaced
patchUser({ xp: me.xp + 10 });            // merge into the cached member without a request

<RequireRole role="moderator">...</RequireRole>
<RequireTier tier="pro" feature="Live events">...</RequireTier>   // otherwise <UpgradePrompt> linking to /upgrade?plan=pro
```

- `status` is `'loading' | 'authenticated' | 'anonymous'`. `user` is the `Me` from `@guild/shared`.
- **The member stays current by itself.** Whenever the server changes the signed-in member (tier, AI credits,
  XP, level, streak, profile, settings — whoever changed it, on any device) it pushes `me.updated`, and the
  `AuthProvider` refetches `GET /api/auth/me`; it does the same after the stream reconnects. Read `useMe()` and
  do not keep your own copy. `refresh()` forces the same refetch; `patchUser` is for optimistic UI only.
- After sign-in or sign-up the screens go to `postAuthPath(user, next)`: `/welcome` while `user.onboarded` is
  false, otherwise the validated `?next=` path or `/home`. The stand-in `/welcome` page ends the way the real
  wizard must: `await updateMe({ onboarded: true })`, then `navigate('/home', { replace: true })`.
- `<ErrorState error={query.error} />` renders the upgrade prompt by itself for an `upgrade_required` error, so
  a page that forwards its query error handles locked content correctly.
- `/register` shows the invite field when `config.inviteOnly` is true and accepts `?invite=CODE`.
- Theme: `useTheme()` from `@/lib/theme.tsx` gives `{ preference, resolved, setPreference }`
  (`'system' | 'light' | 'dark'`). A settings screen only calls `setPreference`: the choice is stored locally for
  the first paint and synced with `settings.theme` on the account, in both directions.

### How to use realtime (`src/lib/realtime.ts`)

One shared `fetch` stream to `GET /api/stream`, opened by the `AuthProvider` while a member is signed in. It
reconnects with backoff (1 s doubling to 30 s, with jitter), at once when the browser comes back online, and
treats 90 s of silence as a dead connection.

```tsx
import { useRealtime, useRealtimeReconnect } from '@/lib/realtime.ts';

useRealtime<{ id: string }>('notification.new', (data) => { /* an exact type */ });
useRealtime('message.*', () => void queryClient.invalidateQueries({ queryKey: ['messaging'] }));  // a namespace
useRealtimeReconnect(() => void queryClient.invalidateQueries({ queryKey: ['messaging'] }));        // missed events
```

- The handler may change on every render without resubscribing. `'*'` matches everything.
- A message is a hint to refetch, never the only copy of the data: invalidate the query and let it load.
- `useRealtimeStatus()` returns `'idle' | 'connecting' | 'open' | 'reconnecting'`.
- In a test, `realtime.dispatch({ type, data })` delivers a message to the subscribers (no connection needed).

### Other helpers in `src/lib`

- `storage.get(key, fallback)`, `storage.set`, `storage.remove`, and
  `const [value, setValue] = useStoredState('learning.lastTrack', null)` (shared across tabs). Keys are prefixed
  with `guild.`; namespace yours by feature. A write that fails is kept in memory for the page load.
- `getPlatformInfo()` returns `{ platform: 'web' | 'pwa' | 'electron' | 'capacitor', os, isNativeShell,
  isStandalone, isTouch }`. `<html>` carries `data-platform` and `data-os` for CSS.
- `shareUrl(path)` from `@/lib/links.ts` builds the absolute link a member can paste elsewhere (the community's
  public address, never the shell's internal origin): every "copy link" uses it. `useSupportEmail()` from
  `@/lib/config.ts` is the address members write to for help (the operator's, from `GET /api/config`): print that,
  not `BRAND.supportEmail`.
- `useDocumentTitle(title)`, and `cn(...)`, which merges Tailwind conflicts so the last class wins. That is what
  makes a `className` passed to a `@/ui` component a reliable override: `<PageHeader className="mb-4" />`.

### How to use the UI kit (`import { ... } from '@/ui'`)

Build screens from these and do not restyle them per feature; pass `className` for layout tweaks.

| Group | Exports |
| --- | --- |
| Actions | `Button` (`variant`: primary, secondary, ghost, accent, danger, inverse, link; `size`: sm, md, lg; `loading`, `icon`, `iconRight`, `fullWidth`; a `<button>`, a router link with `to`, an anchor with `href`), `IconButton` (`label` required, `icon`, `variant`, `size`, `loading`, `badge`) |
| Forms | `Field` (`label`, `hint`, `error`, `required`, `optional`, `labelAction`, `hideLabel`), `Input` (`leading`, `trailing`), `PasswordInput`, `Textarea`, `Select` (`options`, `placeholder`), `Checkbox`, `Switch` (`trailing`), `RadioGroup` (`variant`: list or cards, `columns`), `SegmentedControl`, `useFieldControl`, `CONTROL_CLASSES` |
| Surfaces | `Card` (`variant`: surface, raised, outline, sunken, brand, inverse; `padding`: none, sm, md, lg; `to`, `interactive`, `as`), `CardHeader` (`title`, `description`, `eyebrow`, `action`), `CardTitle`, `CardDescription`, `CardFooter`, `PageHeader` (`title`, `eyebrow`, `description`, `actions`, `back`, children under the header row), `Section` (`title`, `description`, `action`), `Divider`, `Kbd`, `VisuallyHidden`, `Logo`, `LogoMark`, `ThemeScope`, `Portal` |
| Data display | `Badge` (`tone`: neutral, brand, accent, success, warning, danger, info, gold; `variant`: soft, solid, outline; `dot`, `icon`), `CountBadge`, `Tag` (static, `selected` + `onSelectedChange`, `onClick`, `onRemove`), `Avatar` (`name`, `src`, `seed`, `size` xs to 2xl, `square`, `badge`), `AvatarGroup`, `avatarColor`, `ProgressBar`, `ProgressRing`, `RelativeTime`, `Markdown` (`compact`), `preloadMarkdown`, `Prose`, `CopyButton` |
| Navigation | `Tabs` + `TabList` + `Tab` + `TabPanel`, `NavTabs` (tabs that are routes), `Pagination`, `pageRange`, `LoadMore` |
| Overlays | `Dialog` (`size`: sm, md, lg, xl), `Sheet` (`side`: bottom, right, left), `ConfirmDialog`, `DropdownMenu` + `DropdownMenuItem` / `Label` / `Separator` / `RadioGroup` / `RadioItem`, `Tooltip`, `ToastProvider`, `useToast` |
| States | `Alert` (`tone`, `title`, `actions`, `onDismiss`), `Spinner`, `PageLoader`, `Skeleton`, `SkeletonText`, `SkeletonGroup`, `EmptyState` (`icon`, `title`, `description`, `action`, `secondaryAction`, `size`, `headingLevel`), `ErrorState` (`error`, `onRetry`, `title`, `description`, `size`), `UpgradePrompt` (`tier`, `feature`, `compact`) |
| Formatting | `formatNumber`, `formatCompactNumber`, `formatPercent`, `formatMoney`, `formatDuration`, `formatDate`, `formatTime`, `formatDateTime`, `formatRelativeTime`, `formatShortRelativeTime`, `pluralize`, `initialsOf`, `cn` |

A data view handles loading, error, empty and content, in that order:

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

- `Dialog` is a centred modal on large screens and a bottom sheet on phones; use `Sheet` for filters and
  pickers. Both trap focus, close on Escape and on an overlay click (unless `dismissable={false}`), lock page
  scroll and return focus to the trigger. Initial focus: `initialFocusRef`, else `[data-autofocus]`, else the
  first control. Open one dialog at a time: a dialog opened from inside another in the same render closes in the
  wrong order on Escape.
- `Markdown` never renders raw HTML, opens external links in a new tab with `rel="noopener noreferrer nofollow"`,
  routes in-app links (`/learn/...`) through the router, gives code blocks a copy button, and shows a picture
  only when the app hosts it itself (a picture on another server becomes a link, so reading never contacts a
  third party). Its parser is a
  separate chunk: call `preloadMarkdown()` from a page that is about to show Markdown to avoid the placeholder.
- Controls are 44px tall below the `sm` breakpoint. Give a small interactive element the `touch-target` utility:
  it extends the hit area to 44px without changing the visual size.
- Icons come from `lucide-react`; pass the component (`icon={Plus}`), not an element.

### Design tokens (`src/styles/tokens.css`, `src/styles/index.css`)

The identity: warm paper neutrals and deep ink, the brand indigo (`BRAND.themeColor`, `#4f46e5`) for action, an
ember accent for energy (streaks, highlights), gold for paid plans and XP. Display type is Fraunces (serif), text
is Instrument Sans, code is JetBrains Mono; all three are bundled, nothing loads from a CDN.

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
- Type scale: `text-display` (hero), `text-title` (page h1), `text-heading` (cards, sections), `text-subheading`,
  `text-body`, `text-caption`, `text-eyebrow` (small caps label, usually with `text-accent-text`).
  `font-display`, `font-sans`, `font-mono` select a family. `mark-ember` puts an ember marker stroke under one
  emphasised word of a display heading.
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
  360px first: nothing may scroll sideways, and touch targets are at least 44px.

### How to write a test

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

- `mockApi` keys are `"METHOD /path"` without the query string; a route is a `Response` or a function of
  `{ url, method, headers, body }`. Anything unmatched answers 404 `not_found`.
- `renderApp(ui, { path, route, routes })` mounts the element in the real providers (query client, theme, toasts,
  auth without a realtime connection) and a memory router; pass `route: '/learn/:trackId'` when the page reads
  params.
- `eventStream(chunks)` builds a `text/event-stream` response for a streaming endpoint.
- `realtime.dispatch({ type: 'notification.new', data })` from `@/lib/realtime.ts` delivers a realtime message.
- Never depend on the real lesson library or a running server in a unit test.

### End-to-end tests (`e2e/`, `playwright.config.ts`)

`npm run build && npm run e2e` runs every journey twice against the production bundle: in a 1440 × 900 desktop
window and on a 390 × 844 phone. Each project has its own server (`e2e/server.mjs`, ports `E2E_PORT` and the
next one) with a fresh temporary database and the fixture library in `e2e/fixtures/content`, never `content/`.

- `tests/first-run.setup.ts` is the first visit (the first account becomes the admin) and runs before everything
  else; `tests/last-run.teardown.ts` changes who may register and runs after everything else. Every other spec
  signs up its own members and must not depend on another spec, on the order of files or on a member count.
- `support/app.ts` is the fixture: `app.member({ name?, tier?, onboarded? })`, `app.owner()`, `app.visitor()`,
  `member.page()`, `member.api` (the JSON API as that member), `app.phone`, plus `expectHealthy(page)` (one h1,
  no error state, no sideways scroll). A page error or a 5xx from `/api` fails the test that caused it.
- Arrange through the API, then click through only what the journey is about. Find things the way a member
  does: by role and name. When a journey fails, decide first whether the product or the test is wrong.
- The phone project differs where the shell does (bottom tabs, `/me`): branch on `app.phone`, not on widths.
- `E2E_SCREENSHOTS=1 npx playwright test screens` photographs every main screen in both themes and writes
  what `support/audit.ts` measured (content outside the window, cut-off text, contrast, touch targets).
- No test may reach a real third party: there is no AI key and no payment provider in the e2e server.

### Build and run

```bash
npx tsc --noEmit -p apps/web             # typecheck (from the repo root)
cd apps/web && npx vitest run            # all web tests
cd apps/web && npx vitest run src/features/learning
cd apps/web && npx vite build            # writes dist/, which the server hosts
```

- `npm run dev -w @guild/web` serves on 5173 and proxies `/api` to `http://localhost:8787` (override with
  `GUILD_API_TARGET`); event streams pass through unbuffered.
- The build splits vendor code into long-lived `react` and `data` chunks, and every page into its own chunk.
- `/dev/ui` exists in development, or in a build made with `VITE_ENABLE_UI_GALLERY=true`; not in a normal
  production build.
- `VITE_API_URL` sets the API origin for native shells and split deployments.

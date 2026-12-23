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

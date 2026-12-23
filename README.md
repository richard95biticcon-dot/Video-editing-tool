# Marketers Guild

A membership community and learning platform for people who love marketing. One codebase runs in the browser,
installs on phones as a PWA (with Capacitor shells for the app stores) and ships as a desktop app (Electron).

- **A lesson library**: 1,920 lessons in 48 tracks (about 2.1 million words, 190 hours of reading). Every lesson
  credits the thinkers it builds on, adds an upgrade of its own, and ends with an action step and a quiz.
- **A community**: 13 spaces, posts, threaded comments, reactions, follows, mentions, a member directory, direct
  messages, events with RSVP and calendar files, notifications, reports and a moderation queue.
- **Progress that feels good**: XP, levels, streaks, a weekly goal, 26 badges and week / month / all-time
  leaderboards.
- **An AI coach** that knows the lesson you are reading and your business, plus four structured tools (Offer
  Grader, Hook Lab, Copy Critique, Lesson Action Plan). It runs on Claude through a platform API key that spends
  members' credits, or on a member's own key.
- **Membership**: free, Pro and Elite plans, Stripe subscriptions, upgrade codes, invites and admin grants.
- **An admin console**: overview, members (plans, roles, suspension, password reset links, email corrections),
  moderation, invites, content health, settings (who can join, announcements, the support address, the Terms and
  the Privacy policy) and an audit log.
- **Accounts without email**: the product sends no email. A forgotten password is reset with a one-time link an
  admin issues, and a member can close their own account for good from their settings.

"Marketers Guild" is a working title. The name, tagline and legal name live in `packages/shared/src/brand.ts`
and nowhere else; the support address there is only the default until the operator sets their own.

`CLAUDE.md` is the architecture guide for anyone changing the code. This file is for running, configuring and
shipping the product.

## Quick start

Node 22.13 or newer. There are no native dependencies: the database is Node's built-in SQLite.

```bash
npm ci
npm run seed     # optional: six demo members and demo activity (development only)
npm run dev      # API on http://localhost:8787, web app on http://localhost:5173 (hot reload)
```

Open http://localhost:5173. Without the seed, the first account you register becomes the admin. With it, sign in
as one of the demo accounts (password `guild-demo-password`):

| Account | Role | Plan |
| --- | --- | --- |
| `admin@demo.example.com` | admin | Elite |
| `maya@demo.example.com` | moderator | Elite |
| `leo@demo.example.com`, `priya@demo.example.com` | member | Pro |
| `sam@demo.example.com`, `jo@demo.example.com` | member | Free (Jo has not finished onboarding) |

Demo data is labelled as such, lives only on `@demo.example.com` accounts, and the seed refuses to run against a
production configuration. Delete `data/` to start from an empty database.

To run it the way production does:

```bash
npm run build                                   # apps/web/dist and apps/server/dist/server.mjs
APP_SECRET="$(openssl rand -base64 48)" PUBLIC_URL=http://localhost:8787 npm start
```

The server hosts the web app on the same port. `apps/server/dist/server.mjs` is a single file with every
dependency bundled in; it needs only Node 22, the web build and the `content/` folder next to it.

A production server does not hand the admin role to whoever registers first. On a fresh database it prints a
one-time setup link to its log (`/register?setup=XXXX-XXXX-XXXX`); the account created with it becomes the admin.
Or set `ADMIN_EMAIL` and register with that address. See "The first admin" below.

## Commands

```bash
npm run dev               # server + web with hot reload
npm run build             # production build of web and server
npm start                 # run the built server (serves the built web app)
npm run seed              # demo members and demo data, safe to run twice
npm run typecheck         # tsc --noEmit in every workspace
npm test                  # unit and API tests in every workspace (vitest)
npm run e2e               # Playwright against the production build (run "npm run build" first)
npm run content:validate  # validate every curriculum and lesson
npm run content:stats     # how much of the library is written and valid
```

## Configuration

Everything is optional in development. Copy `.env.example` to `.env` in the repository root, or set real
environment variables (they win over the file). Relative paths are resolved from the repository root.

### Server

| Variable | Default | What it does |
| --- | --- | --- |
| `NODE_ENV` | `production` for the built server, `development` for `npm run dev` | `development`, `production` or `test`. |
| `PORT` | `8787` | Port to listen on. |
| `HOST` | `0.0.0.0` (`127.0.0.1` when standalone) | Interface to listen on. |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` or `silent`. |
| `DATA_DIR` | `./data` | Folder for the SQLite database and, in development, the generated secret. |
| `DATABASE_PATH` | `<DATA_DIR>/guild.sqlite` | The database file. |
| `CONTENT_DIR` | `./content` | The lesson library. |
| `CONTENT_WATCH` | `false` | Reload the library automatically when files under `CONTENT_DIR` change. |
| `WEB_DIST` | `./apps/web/dist` | The built web app the server hosts. |
| `APP_SECRET` | generated in development | **Required in production**, 32+ characters. Encrypts stored API keys and signs links. Keep it secret and never change it: stored keys become unreadable. |
| `PUBLIC_URL` | `http://localhost:<PORT>` | The address members use. In production set your `https://` address: it is the origin allowed to make requests and it decides whether session cookies are `Secure`. |
| `CORS_ORIGINS` | none | Extra origins allowed to call the API with credentials, comma separated. The native shells are always allowed. |
| `TRUST_PROXY` | `0` | Number of reverse proxies in front of the server. Needed for correct per-client rate limits: behind a proxy with `0`, every member shares one address. The server warns at start-up when `PUBLIC_URL` is `https` and this is `0`. |
| `REGISTRATION` | `open` | `open`, `invite` or `closed`. An admin can override it in the app. The first account can always be created. |
| `ADMIN_EMAIL` | none | In production: the account registered with this email becomes the first admin. Without it the server prints a one-time setup code to its log, and the first account must be created with that code. In development the first account is the admin. |
| `SUPPORT_EMAIL` | the placeholder in `brand.ts` | Where members are told to write for help (sign-in page, footer, billing pages). An admin can change it under Admin > Settings; the saved address wins. |
| `ANTHROPIC_API_KEY` | none | The platform's Claude API key. An admin can also save one in the app; a saved key wins. |
| `STRIPE_SECRET_KEY` | none | Turns card payments on (together with at least one price). |
| `STRIPE_WEBHOOK_SECRET` | none | Signing secret of the webhook endpoint. |
| `STRIPE_PUBLISHABLE_KEY` | none | Read into the configuration; checkout is a redirect to Stripe, so nothing uses it today. |
| `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_PRICE_PRO_YEARLY`, `STRIPE_PRICE_ELITE_MONTHLY`, `STRIPE_PRICE_ELITE_YEARLY` | none | Stripe price ids. A plan and period without a price cannot be bought. |
| `KEEP_ALIVE_TIMEOUT_MS` | `75000` | How long an idle keep-alive connection stays open. Keep it above the idle timeout of the proxy in front. |
| `BODY_LIMIT_BYTES` | `1048576` | Largest request body. |
| `COOKIE_SECURE` | on in production unless `PUBLIC_URL` is `http://localhost` | Force the cookie's `Secure` flag on or off. |
| `RATE_LIMITS` | `true` | `false` switches every rate limit off (load tests only). |
| `SCRYPT_COST` | `32768` | Work factor of the password hash, a power of two. |
| `GUILD_STANDALONE` | `false` | Single-user mode used by the desktop app's local edition: local interface, generated secret kept in `DATA_DIR`, cookies not `Secure`, registration closed once the first account exists. |

### Build time and shells

| Variable | Used by | What it does |
| --- | --- | --- |
| `VITE_API_URL` | web build, mobile build | API origin when the web app is not served by the server. Required for the mobile shells, where `GUILD_API_URL` is accepted as another name for it. |
| `VITE_ENABLE_UI_GALLERY` | web build | `true` includes the component gallery at `/dev/ui` in a production build. |
| `GUILD_API_TARGET` | `npm run dev -w @guild/web` | Where the dev server proxies `/api` (default `http://localhost:8787`). |
| `GUILD_APP_ID` | desktop and mobile builds | Application id under a domain you own. Set it before the first release; it can never change. |
| `GUILD_HOMEPAGE` | desktop build | Homepage written into the installers. |
| `GUILD_MOBILE_CLEARTEXT` | mobile build | Allows an `http://` server address for local testing. |
| `GUILD_DESKTOP_SERVER_URL` | desktop build | Ties the community edition to one community: the app opens it directly and offers no other connection. |
| `GUILD_DESKTOP_EDITION` | desktop build | `local` builds the owner's local edition (bundled server and library) instead of the community edition; the same as `node build.mjs --edition=local`. |
| `GUILD_DESKTOP_SERVER_BUNDLE`, `GUILD_DESKTOP_WEB_DIST`, `GUILD_DESKTOP_CONTENT_DIR` | desktop app, local edition | Point the shell at builds outside the default locations. |
| `GUILD_DESKTOP_DEVTOOLS`, `GUILD_DESKTOP_NO_SANDBOX`, `GUILD_DESKTOP_DISABLE_GPU` | desktop app | Debugging and CI switches (see `apps/desktop/README.md`). |
| `E2E_PORT` | `npm run e2e` | Port of the first throwaway server the end-to-end tests start; the phone project uses the next one (default `8791` and `8792`). |
| `E2E_SCREENSHOTS`, `E2E_SCREENS_DIR` | `npm run e2e` | `E2E_SCREENSHOTS=1 npx playwright test screens` also photographs every main screen in both themes and both sizes, with a list of measured problems, into `e2e/test-results/screens` or the folder named. |

## The lesson library

The library is plain files under `content/`:

```
content/tracks.json                      the 48 tracks and their categories
content/curriculum/<track>.json          the planned lessons of a track: slug, title, level, module, order
content/lessons/<track>/<slug>.md        one lesson: frontmatter, eight fixed sections, a three-question quiz
content/LESSON_FORMAT.md                 the format, the writing standard and the honesty rules
```

How it works:

- At start-up the server reads and validates every lesson and keeps the valid ones in memory. **A file that fails
  validation is never shown to members**; it is listed under Admin > Content with its errors.
- Lessons are never sent to the browser in bulk. The web bundle contains no lesson text; pages fetch a library
  overview (about 27 KB), one track (about 25 KB) or one lesson (about 10 KB) at a time.
- Search is a SQLite FTS5 index over titles, summaries and bodies. It is rebuilt when the library changes and
  reused on restart when it has not. A locked lesson can be found, but never by a snippet of its body.
- **Access**: module 1 of every track (5 lessons, 240 in total) is free; the rest needs Pro. The rule is one
  function, `canAccessLesson` in `packages/shared/src/plans.ts`. A locked lesson returns its title, summary,
  objectives and credits, never its body or quiz. Quiz answers are graded on the server and never sent ahead.
- Passing a quiz and marking a lesson complete are separate actions. A track is complete when every published
  lesson in it is complete.

Adding or changing a lesson:

1. Add the lesson to `content/curriculum/<track>.json` (or pick a planned slug that is not written yet).
2. Write `content/lessons/<track>/<slug>.md` following `content/LESSON_FORMAT.md`. Lessons are original writing
   that credits its sources; they never reproduce source text and never invent facts, studies or testimonials.
3. Validate: `node scripts/validate-lessons.mjs content/lessons/<track>/<slug>.md` (or `npm run content:validate`
   for everything).
4. Make it live: restart the server, press **Reload** under Admin > Content, or run with `CONTENT_WATCH=true`.

A new track is a new entry in `content/tracks.json` plus its curriculum file.

Member progress, notes, bookmarks and XP are stored by lesson id (`<track>/<slug>`). To rename a lesson, change
the slug, the file name and the `id`, and list the old slug under `"formerSlugs"` on its curriculum entry: on the
next start or reload the server moves what members stored to the new id and old links open the lesson at its new
address (`content/LESSON_FORMAT.md`, "Renaming a lesson"). `npm run content:validate` checks the former slugs. A
rename that is not declared loses nothing on disk, but members see the lesson as new until the old slug is added;
the server log names the lesson that disappeared. Lesson discussions and coach conversations are keyed by the
lesson id too and do not follow a rename yet.

## AI connections and credits

The coach and the tools call Claude from the server through the official `@anthropic-ai/sdk`; the browser never
sees a key. A request runs on one of two connections:

- **The platform connection**: `ANTHROPIC_API_KEY`, or a key an admin saves under Settings > AI (the saved key
  wins). Members spend **AI credits** against it. `GET /api/config` reports `features.ai: true` once it exists.
- **A member's own key**, saved under Settings > AI. Requests on it spend no credits and are not limited by the
  plan. Own keys are checked with one small request before they are saved, encrypted at rest with `APP_SECRET`
  (AES-256-GCM), shown masked, and never returned or logged. A member whose own key is rejected is asked to fix or
  remove it; the app does not silently fall back to the platform connection.

Without either, every AI screen says so and links to the settings page; nothing else in the product depends on AI.

Credits:

- One credit is one US cent of API list price, computed from the token usage each response reports. The price
  table is in `packages/shared/src/ai.ts`.
- Plans include 25 (free), 600 (Pro) and 3,000 (Elite) credits. The balance is topped up to the plan's allowance
  at the start of every calendar month (UTC), applied the first time the member uses anything AI that month.
  Credits above the allowance are kept.
- A move to a higher plan adds, at once, the part of the new allowance the member has not been given yet that
  month: a free member with 3 credits left who goes Pro has 578 (3 + 600 - 25), not 600. Moving down adds and
  removes nothing, so going back and forth between plans never adds credits twice. The AI module alone applies
  this rule, whoever changed the plan (Stripe, a code, an admin).
- A request that cannot be afforded is refused before any API call (`insufficient_credits`), and the reply length
  is capped to what the balance covers. While a reply is being written its worst-case cost is set aside, so
  several requests at once cannot together spend more than the balance; one that would only fit into credits
  that are set aside is refused with `conflict` until the other finishes. The holds live in the server's memory.
- A finished reply is charged what the API reported. A reply the member stops is charged the real prompt tokens
  plus an estimate of the reply (the text received, or the time the model was generating at an assumed 100
  tokens a second, whichever is larger, capped at the request's limit). An empty reply is still charged, and the
  error says what it cost.
- Every change to a balance is a line in the member's ledger: usage, monthly top-ups, plan changes, admin grants
  and admin corrections.
- Admins choose the platform model, grant credits, and see usage under Settings > AI; saving or removing the
  community key, changing the model and granting credits are written to the audit log. The default model is
  `claude-opus-5-6`.

Replies stream over server-sent events with a keep-alive comment every 15 seconds; the tools answer as an event
stream too, so a long run is not cut by a proxy's idle timeout. A refusal (`stop_reason: "refusal"`) is shown as
such, and stopping a reply cancels the request upstream.

## Membership and payments

Plans are defined in `packages/shared/src/plans.ts` (names, **placeholder list prices**, credits, feature lists).
The feature lists name only what the product enforces.

| Plan | Library | Community | AI |
| --- | --- | --- | --- |
| Explorer (free) | Module 1 of every track | Open spaces; can reply to messages | 25 credits a month, or an own key |
| Pro | Everything | The Pro space, starting direct messages, events reserved for Pro | 600 credits a month, AI tools |
| Elite | Everything | The Elite Roundtable space, events reserved for Elite | 3,000 credits a month, AI tools |

A member's plan is the highest thing they are entitled to right now:

- **A Stripe subscription.** Checkout and the customer portal are Stripe-hosted pages reached by redirect. Without
  Stripe keys, every payment endpoint answers `billing_not_configured` and the upgrade page says payments are not
  set up; codes and grants still work.
- **A code.** Admins create codes (plan, duration, maximum uses, expiry) under Admin > Invites. Members redeem them
  on the upgrade page; in `invite` registration mode a valid code is also what lets someone sign up.
- **A grant** from an admin, with an optional end date. Changing a member's plan from the admin console creates one.

When an entitlement ends, the member falls back to whatever is left, or to free. Unspent credits are never taken
away on a downgrade.

A member who cannot sign in is not left paying: a suspended member's subscription is set to end with the period
they paid for (picked up within about a minute; reinstating them does not switch renewal back on), and a closed
account's subscription is cancelled at once. Both outcomes, and a failure to reach Stripe (retried every ten
minutes), are written to the audit log.

An invite or upgrade code never admits more people than it has uses, however many sign up at the same moment.

Setting up Stripe:

1. Create four recurring prices (Pro and Elite, monthly and yearly) and set the `STRIPE_PRICE_*` variables. The
   upgrade page shows the amount Stripe will charge, read from each price. The public pricing and landing pages
   show the list prices from `plans.ts`, so keep the two the same: Admin > Settings lists both side by side, and
   the overview and the server log warn about any difference. A price that is archived, missing or bills on the
   wrong schedule is kept off sale.
2. Set `STRIPE_SECRET_KEY`.
3. Add a webhook endpoint at `<PUBLIC_URL>/api/billing/webhook` for `checkout.session.completed`,
   `customer.subscription.*`, `invoice.paid` and `invoice.payment_failed`, and set `STRIPE_WEBHOOK_SECRET`.
4. Enable the customer portal in the Stripe dashboard.

The webhook verifies Stripe's signature over the raw body and handles duplicate and out-of-order events; an
event that cannot be ordered against what is stored is settled by asking Stripe for the subscription.

## Accounts, recovery and site settings

The product sends no email, so everything that usually arrives by email runs through a person.

**The first admin.** In development, in tests and in the desktop app's local edition the first account created
is the admin. A hosted production server gives the role only while no admin exists, and only to:

- the account registered with `ADMIN_EMAIL`, or
- without that setting, the account created with the one-time setup code the server prints to its log at start-up
  (as a ready-made `/register?setup=...` link). Nobody else can register until that account exists.

The address in `ADMIN_EMAIL` is not verified (there is no email), so register with it before you announce the
site. The setup code is logged at `warn` level: it is not printed with `LOG_LEVEL=error` or `silent`.

**A forgotten password.** `/login` has "Forgot your password?", which says that an admin of the community issues
reset links and shows the support address. The admin opens the member under Admin > Members and presses "Create
password reset link": a one-time link, valid for 24 hours, shown once, to pass on privately. Only its hash is
stored, a new link cancels the earlier one, and creating one is written to the audit log. The link opens
`/reset/<token>`, where the member chooses a new password; that signs the account out on every device.

**A wrong email address.** Members cannot change their address themselves. An admin corrects it on the same card
("Change email"); it must not belong to another account, and the change is audited. No message is sent to either
address.

**Closing an account.** A member closes their own account under Settings > Account, confirmed with their
password. Staff cannot do it for them, and the last admin cannot close theirs. It cannot be undone:

- Erased: name (shown as "Deleted member"), handle, email, bio, headline, picture, business profile and
  settings; every session; conversations with the AI coach, tool results and the member's own API key; their
  seats at upcoming events; notifications that told other members about them.
- Cancelled: a card subscription, at once.
- Kept, without a name: the messages they sent (in the conversations of the people they wrote to), their posts
  and comments (hidden from members, on record for moderators), lesson progress and XP, AI usage and credit
  ledger rows, and the audit log. Open reports about them are closed.
- The admin console shows the record as "Closed"; nothing about it can be changed.

**Site settings** (Admin > Settings > Site):

- *Support address*: where members are told to write. Until it is set (here or with `SUPPORT_EMAIL`) the app
  shows the placeholder from `brand.ts`, which reaches nobody; the admin overview warns about it.
- *Terms and Privacy policy*: the software ships with **no legal text**. The operator writes or pastes each
  document in Markdown (up to 60,000 characters), previews it and publishes it. `/terms` and `/privacy` show a
  published document with its last-updated date, and "Not published yet" until then; the sign-up form names only
  the documents that are published. Unpublishing is one button. Nothing checks what is published.

**Sessions and limits.** Sessions last 30 days and roll forward. Signing out, changing or resetting the
password, suspension and closure end the matching sessions and their realtime streams immediately. Sign-in is
limited per address and email by failed attempts only, so a stranger cannot lock a member out. A member has at
most four realtime streams; a fifth tab takes over from the oldest, which reconnects when it is looked at again.

## Platforms

### Browser

`npm run build` writes `apps/web/dist`; the server hosts it. Measured on this build: the first load is about
214 KB gzipped (190 KB of JavaScript in 8 files, 23 KB of CSS), and every page is its own chunk (136 script
files in all).
Fonts are bundled; nothing loads from a CDN. The screens are built for 360 px first and switch from a bottom tab
bar to a sidebar at 1024 px.

### Installable PWA

The same build is installable: a manifest, icons and a service worker (`/sw.js`). Settings > Profile explains
how to install on each platform. Lessons and library pages a member has opened stay readable offline, after a
reload and when the connection drops while the app is open; sign-in, writes, AI, billing and messaging always go
to the network, and stored lesson data is cleared on sign-out (also from a hard-reloaded page the worker does not
control). A sign-out made offline is remembered and sent to the server when the connection returns. A new version
waits for the member to accept it. With the member's permission, the app can raise a system notification for a
new in-app notification while it is open in the background; nothing arrives while it is closed.

### Desktop (Electron)

```bash
npm ci
npm run start -w @guild/desktop          # run the community edition
npm run dist -w @guild/desktop           # community-edition installers for the platform you are on, in apps/desktop/release/
npm run start:local -w @guild/desktop    # run the local edition (needs "npm run build" first)
npm run dist:local -w @guild/desktop     # local-edition installers, in apps/desktop/release/local/
npm run build && xvfb-run -a npm run smoke -w @guild/desktop   # the smoke test of both editions (Linux without a display)
```

There are two editions, chosen at build time:

- The **community edition** is the default and the one to hand to members: a hardened window onto the community
  you host. It contains no server and no lessons (its `resources/` folder holds only `app.asar`). On first run it
  asks for the community's address; built with `GUILD_DESKTOP_SERVER_URL=https://guild.example.com` it opens that
  community directly and offers no other connection. It ignores `--standalone` and refuses to run a local server.
- The **local edition** (`--edition=local`, or `GUILD_DESKTOP_EDITION=local`) is the owner's own copy: it ships
  the server bundle and the whole library inside the app and runs them on one computer, for one person
  (registration closes after the first account, who is the admin). Its files are named `-local-` and written to
  `release/local/`. It contains every lesson, so it is built only on request and must not be distributed.

Both editions sandbox the page, give it no Node access, send other sites to the system browser and grant only
clipboard writing, fullscreen and notifications. Details, signing and command-line switches: `apps/desktop/README.md`.

### Mobile (Capacitor)

```bash
cd apps/mobile
VITE_API_URL=https://guild.example.com npm run build:web
npm run sync:android && npm run open:android      # needs Android Studio
npm run add:ios && npm run open:ios               # on a Mac with Xcode
```

The shells carry the web build and talk to your server with bearer tokens. The server address is compiled in, so
each community builds its own app. Details: `apps/mobile/README.md`.

## Deployment

One Node process, one SQLite file, one folder of lessons.

**Docker**

```bash
echo "APP_SECRET=$(openssl rand -base64 48)" >> .env
echo "PUBLIC_URL=https://guild.example.com" >> .env
echo "ADMIN_EMAIL=you@example.com" >> .env        # or use the setup link from "docker compose logs"
docker compose up -d --build
```

Compose refuses to start without `APP_SECRET` and `PUBLIC_URL`.

The image runs as a non-root user on a read-only file system with the database on the `guild-data` volume
(`/data`) and a health check on `/api/health`.

**Without Docker**

```bash
npm ci && npm run build
NODE_ENV=production APP_SECRET=... PUBLIC_URL=https://guild.example.com node apps/server/dist/server.mjs
```

Checklist:

- Put it behind a TLS-terminating reverse proxy and set `PUBLIC_URL` to the public address and `TRUST_PROXY` to
  the number of proxies. Do not buffer `/api/stream`, `/api/ai/chat` or `/api/ai/tools/*/run` (server-sent
  events; the server sends `X-Accel-Buffering: no` and keep-alive comments), and allow long-lived connections on
  them.
- Create the admin account: set `ADMIN_EMAIL` and register with that address, or open the `/register?setup=...`
  link the server prints to its log when it starts without an admin. Nobody else can claim the role.
- Under Admin > Settings set the support address and publish your Terms and Privacy policy. The admin overview
  lists what is still missing ("Before you open the doors").
- Back up `DATA_DIR`. The database runs in WAL mode: copy it with `sqlite3 guild.sqlite ".backup backup.sqlite"`
  or stop the server first. Keep `APP_SECRET` with the backup, or stored API keys cannot be read.
- Sizing, measured with the full library on the built server on one machine: about 1.6 s from start to the
  first answered request on an empty database (it builds the search index) and about 0.9 s after that; about
  145–165 MB of memory at rest. Reloading the library from the admin console takes about half a second and no
  longer blocks other requests; three reloads in a row raised memory to about 290 MB, so give a server that
  reloads often 1 GB.
- Rate limits and the realtime hub live in the process's memory, and SQLite is a local file: run **one**
  instance. There is no clustering.
- Before launch, replace the placeholders: the list prices in `plans.ts`, `legalName` in `brand.ts` and the
  application ids (all need a rebuild), and set the support address and publish the Terms and the Privacy
  policy in the admin console (no rebuild).

## Tests

| Command | What runs | Where |
| --- | --- | --- |
| `npm test` | 1,045 unit and API tests: server (483, including `test/integration.test.ts`, which runs the seams and event chains between all seven modules), web (500), desktop (59), mobile (3) | `apps/*/src/**/*.test.ts(x)`, `apps/server/test/` |
| `npm run e2e` | 54 Playwright journeys against the production build with a fixture library, each in a 1440 × 900 desktop window and on a 390 × 844 phone (Chromium; 3 of the 108 runs are skipped where a journey belongs to one size only): first run and onboarding, lessons and quizzes, locked lessons, search, bookmarks and notes, the community, direct messages and live notifications, events, the leaderboard and achievements, the AI coach without a connection, plans and upgrade codes, the admin console, a password reset link from creation to sign-in, an email correction, closing an account, publishing the Terms, a report that closes when its post is deleted, settings, sign-out and sign-in, installability and offline reading, registration modes, and every route down to 360 px | `e2e/`, `playwright.config.ts` |
| `npm run smoke -w @guild/desktop` | 36 checks of the Electron app in both editions (needs `npm run build`) | `apps/desktop/scripts/smoke.mjs` |
| `node apps/web/src/platform/tooling/verify-pwa.mjs --serve --content=e2e/fixtures/content` (or `--url=<server>`) | 9 checks: manifest, icons, offline reading (after a reload, and when the connection drops while the app is open), what is stored, cache hygiene on sign-out (also after a hard reload) | `--serve` starts the built server itself; needs `npm run build` |
| `npm run content:validate` | Every curriculum (48) and lesson file (1,920), and the former slugs of renamed lessons | `scripts/` |

Tests never use the real library or a real network: server tests and the end-to-end tests run on a temporary
database and a fixture library (`apps/server/test/fixtures/content`, `e2e/fixtures/content`); Claude and Stripe
are replaced by fakes. The desktop smoke test is the exception: its local edition loads the real library.

## Layout

```
apps/server      Hono API on Node 22 + node:sqlite. src/core (shared services), src/modules/<name> (features)
apps/web         React 19 + Vite + Tailwind 4. src/app (shell), src/ui (design system), src/features/<name>
apps/desktop     Electron shell, in two editions (community and local)
apps/mobile      Capacitor shell (Android project committed, iOS generated on a Mac)
packages/shared  Contracts used by server and clients: types, zod schemas, plans, brand, domain events
packages/content Parser, validator and loader of the lesson library
content/         The library
scripts/         Content validators and stats
e2e/             Playwright end-to-end tests
```

Server modules (learning, community, messaging, gamification, ai, billing, admin) never import each other. They
talk through typed domain events (`packages/shared/src/events.ts`) and the HTTP API. `CLAUDE.md` documents the
conventions with working examples.

## What is not included, and what is not verified

Not included:

- **Email.** The server sends none: no address verification, no password reset by email, no notification
  digests, no receipts. Password resets and email corrections go through an admin (see "Accounts, recovery and
  site settings"); the address in `ADMIN_EMAIL` and every member's address are unverified.
- **Push notifications.** Notifications are in-app and realtime. With permission the open app can raise a system
  notification in the background; nothing reaches a member while the app is closed. Event reminders are in-app.
- **Uploads.** No image or file uploads anywhere; a profile picture is a link to an image that is already online,
  or generated initials. Markdown shows only pictures the app hosts itself; others become links.
- **Legal text.** The Terms and the Privacy policy are whatever the operator publishes; the software ships with
  none and does not check them. `legalName` in `brand.ts` is a placeholder.
- **Data export.** A member can close their account but cannot download their data.
- **Horizontal scaling.** One process, one SQLite file. Rate limits, the realtime hub and the AI credit holds
  live in that process's memory.
- **Offline in the native shells.** Offline reading is a PWA feature; the Electron and Capacitor shells do not
  register the service worker.
- **Billing-date credits.** AI credits refill by calendar month (UTC), not on the member's billing date.

Never run against the real thing:

- **The Claude API.** No API key was available. Every model call in the tests goes through a fake client or a
  local stub of the API, so real model behaviour, the quality of the structured tool results, refusal handling,
  prompt-cache hits and the usage numbers credits are charged from are untested. The price table must be checked
  against the current pricing page; the charge for a stopped reply rests on an assumed 100 tokens a second; the
  default model may need 30-day data retention enabled on the API account.
- **Stripe.** All Stripe traffic in the tests is a stand-in. Checkout, the customer portal, webhook deliveries,
  reading prices, and cancelling a subscription for a suspended or closed account have never run against a Stripe
  account.
- **Docker.** The image has not been built or started here (no Docker daemon). `docker compose config` was
  checked; nothing more.
- **CI.** Neither GitHub Actions workflow (`ci.yml`, `desktop.yml`) has ever run; they were only parsed.
- **macOS and Windows installers.** Never built, signed or notarized. Linux packages were built unpacked
  (`electron-builder --dir`) for both editions but not installed. The desktop app passes its smoke test on Linux.
- **Native mobile builds.** The Android project has never been compiled and the iOS project is not generated (no
  SDKs here). The native glue is unit-tested only.
- **Real devices, other browsers, assistive technology.** Everything was checked in Chromium at phone and
  desktop sizes in both themes: not on a physical phone, not in Safari or Firefox, not with a screen reader. The
  install instructions for iOS and macOS are written from platform documentation. System notifications were
  exercised in Chromium only, not in a real Electron window on macOS or Windows.
- **Load.** Nothing was load-tested end to end. The timings in this file are single-machine measurements; a
  search for a very common word takes about 100 ms at 100,000 posts in a scratch benchmark.

Known limitations:

- The public pricing and landing pages show the list prices from `plans.ts`, not the amounts read from Stripe;
  the upgrade page shows Stripe's. The admin is warned when they differ.
- A suspension reaches billing through a one-minute sweep, and reinstating a member does not turn a stopped
  renewal back on.
- Leaderboards can be up to 30 seconds behind for members who did not themselves just earn XP.
- AI credit holds are kept in memory: a second server process on the same database would keep its own.
- After a lesson is renamed, its discussion posts and coach conversations stay attached to the old id.
- A comment or reply notification created before the notification-subjects migration is not withdrawn when its
  comment is deleted (it still links to a live post).
- A report can name a post or comment id that never existed; it shows in the queue as "no longer exists".
- The first membership request after a restart waits up to 3 seconds for Stripe's price answers when card
  payments are configured.
- The demo seed creates accounts at seed time, so demo members show a tenure of zero days next to weeks of
  activity.
- The list prices, the legal name and the application ids are placeholders until the operator replaces them.

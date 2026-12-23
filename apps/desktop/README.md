# Desktop app

The product as desktop software for macOS, Windows and Linux, built with Electron. It comes in two editions, and
which one a build is gets decided when it is built, never on the member's computer.

| | |
| --- | --- |
| ![Community edition, first run: the app asks for the community's address](docs/first-run.png) | ![Local edition: the app running on its own embedded server](docs/standalone.png) |

## Two editions

**Community edition: the default, and the only one to hand to members.** A hardened window onto the community
you host. The installer contains the compiled shell and nothing else: no server, no web build, not one lesson.
A member signs in to your server with their own account, and what they can open is decided there, by their
plan, exactly as in the browser. On first run the app asks for the community's address (https, or http on your
own network) and checks that a server of this product answers there before saving it; the address can be changed
later under **File > Connection…** (macOS: the app menu).

Build it *for* your community and it does not ask at all:

```bash
GUILD_DESKTOP_SERVER_URL=https://guild.example.com npm run dist -w @guild/desktop
```

That build opens your community directly, and has no connection window, no **Connection…** menu item and no
"Connection settings" button: there is nothing to change.

**Local edition: your own copy. Do not distribute it.** Built only when you ask for it by name
(`--edition=local`, see below). It ships the server bundle, the web build and the **complete lesson library**
inside the app and runs them on the computer it is installed on: `127.0.0.1`, a port picked by the operating
system, the database in the user data folder, no internet connection needed. It is single-user: the first
account created on that computer becomes its administrator on the top plan, and registration closes after it.
Anyone who has this installer has the whole paid library, for ever, without an account on your community. That
is why it is a separate build with its own file names (`…-local-…`) and its own output folder
(`release/local/`), and why none of the default scripts or the release workflow produce it. Its first-run window
also offers **Connect to a community**, so you can use the same app for both.

| | Community edition | Local edition |
| --- | --- | --- |
| Built by | `npm run dist` (the default) | `npm run dist:local` (explicit) |
| For | members | the owner |
| Contains | the shell | the shell, the server, the web app, every lesson |
| Accounts and access | your server decides | one local account, administrator, everything unlocked |
| Works offline | no | yes |
| `--standalone` switch | ignored | uses this computer |

## Run it from a checkout

Node 22.13 or newer. From the repository root:

```bash
npm ci                                  # installs Electron too
npm run start -w @guild/desktop         # community edition: compiles the shell (apps/desktop/dist) and opens the app

npm run build                           # the web app and the server bundle: only the local edition embeds them
npm run start:local -w @guild/desktop   # local edition
```

`npm run dev -w @guild/desktop` builds the product and starts the local edition in one go. To try the community
edition against a server on your machine, run `npm start` in the repository root and enter `localhost:8787`.

Command-line switches (for managed installs and tests; they apply to one run and store nothing):

| Switch | Effect |
| --- | --- |
| `--server-url=https://guild.example.com` | Connect to that community |
| `--standalone` | Local edition only: use this computer, skipping the first-run window. Ignored by the community edition |
| `--user-data-dir=<folder>` | Keep settings, database and browser profile in that folder |

Linux, running as root or in a container (CI): add `--no-sandbox`, as for any Chromium-based app.

## Build installers

The community edition, for members:

```bash
npm run dist -w @guild/desktop          # installers for the platform you are on, in apps/desktop/release/
npm run dist:mac -w @guild/desktop      # .dmg and .zip, arm64 and x64        (on macOS)
npm run dist:win -w @guild/desktop      # NSIS installer, x64 and arm64        (on Windows)
npm run dist:linux -w @guild/desktop    # AppImage, .deb and .tar.gz, x64      (on Linux)
npm run pack -w @guild/desktop          # the unpacked app only: fast, for checking what ships
```

Set `GUILD_DESKTOP_SERVER_URL` for any of them to tie the build to your community (the build fails on an
address the app itself would refuse). These scripts compile the shell and package it with
[electron-builder](https://www.electron.build) using `electron-builder.config.mjs`; they do not need the
product build. Build each platform on that platform: the `Desktop installers` workflow in
`.github/workflows/desktop.yml` does exactly that on three runners and attaches the installers to the run. It
reads the repository variables `GUILD_APP_ID` and `GUILD_DESKTOP_SERVER_URL`.

The local edition, for yourself:

```bash
npm run dist:local -w @guild/desktop              # builds the web app and the server, then installers in apps/desktop/release/local/
npm run dist:local -w @guild/desktop -- --mac     # one platform (--mac, --win, --linux)
npm run pack:local -w @guild/desktop              # the unpacked app only
```

The same workflow builds it when you start it by hand and choose the edition `local`; its artifacts are named
`desktop-local-…`. A tag never builds it.

How the edition is decided: `build.mjs` takes `--edition=local` (or `GUILD_DESKTOP_EDITION=local`), compiles the
answer into the main process (`src/main/edition.ts`) and writes it to `dist/build-info.json`; the packaging
reads that file, so an installer always contains what its code expects and nothing more. Nothing at run time
can change it: a community build has no server or library to switch to.

Before you publish:

- **Application id.** Set `GUILD_APP_ID` to an identifier under a domain you own (for example
  `com.example.guild.desktop`) for every build. It must never change after the first release. Left unset or
  empty, the id is derived from the product name; anything that is not a reverse-domain identifier fails the build.
- **Signing.** Unsigned builds work but macOS and Windows warn on first start. electron-builder signs when it
  finds the usual variables: `CSC_LINK` and `CSC_KEY_PASSWORD` (a Developer ID certificate) plus `APPLE_ID`,
  `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID` for notarization on macOS; `WIN_CSC_LINK` and
  `WIN_CSC_KEY_PASSWORD` on Windows. A variable that is set but empty (a secret that does not exist in CI) is
  treated as not set.
- **Icons.** `resources/icon.png` and `resources/icons/` are rendered from the product's mark by
  `node apps/web/src/platform/tooling/generate-icons.mjs`; electron-builder derives `.icns` and `.ico` from them.
- **Version.** The installers carry the `version` of `apps/desktop/package.json`.

What ships:

```
app.asar              the compiled shell (dist/), a few kilobytes of JavaScript, HTML and CSS       both editions
resources/server/     apps/server/dist/server.mjs, the same single-file server a hosted community runs   local only
resources/web/        apps/web/dist, the web app                                                          local only
resources/content/    the lesson library (tracks.json, curriculum/, lessons/)                            local only
```

There are no native modules: SQLite is `node:sqlite`, which is part of the Node inside Electron. That was
checked with Electron 45.8.2 (Node 24.24, SQLite 3.54 with FTS5); Electron is pinned to that exact version in
`package.json`. If you change it, run the smoke test below: it fails immediately if `node:sqlite` is missing.

## How it is put together

```
packaging.mjs              build-time decisions: edition, community address, application id, what an installer contains
build.mjs                  compiles the shell for one edition into dist/
src/main/edition.ts        which edition this is and what follows from it at start-up (pure functions)
src/main/main.ts           lifecycle: single instance, the two modes, windows, IPC, shutdown
src/main/local-server.ts   local edition: startServer({ port: 0, standalone: true, registration: 'closed', dataDir, contentDir, webDist })
src/main/protocol.ts       the app:// protocol (see below)
src/main/security.ts       where windows may navigate, which permissions they get (pure functions)
src/main/connection.ts     validating a community's address and checking that a server answers there
src/main/window.ts         the product window: hardening, size and position, context menu
src/main/menu.ts           the application menu
src/main/settings.ts       desktop-settings.json: the connection and the window state
src/preload/               the two preload scripts: the only bridges between pages and the shell
src/shell/                 the shell's own pages: connection window, "starting", "cannot connect"
scripts/smoke.mjs          the end-to-end smoke test
```

**One stable origin.** In the local edition's standalone mode the window does not load `http://127.0.0.1:<port>`: the port is
different on every launch, and with it the origin, so everything the web app keeps in the browser profile
(the session, the theme) would be lost each time. Instead the window loads `app://guild/`, a custom protocol
whose handler passes every request to the local server and streams the answer back (server-sent events
included). The server already trusts that origin (`NATIVE_ORIGINS` in `apps/server/src/core/config.ts`). In
hosted mode the window loads the community's address directly.

**Hardening.** Every window runs with `contextIsolation`, `sandbox` and without Node integration or `<webview>`.
Navigation is restricted to the product's origin (and the shell's own pages); any other `http`, `https` or
`mailto` link opens in the system browser; everything else (`file:`, custom schemes) is refused. New windows
are never created. Permission requests are refused except copying to the clipboard, full screen and system
notifications (which the product only shows after the member switches them on). The preload bridge
(`window.guildDesktop`) exposes four facts (version, platform, mode, server address) and at most two one-way
requests (retry loading and, unless the build belongs to one community, open the connection window); IPC
handlers check which window and which origin a message comes from. Packaged builds switch off Electron's "run as Node", `NODE_OPTIONS` and inspector
fuses and load code only from `app.asar`.

**Sessions.** Inside the desktop app the web client signs in with a bearer token (it detects Electron), kept
in the app's own browser profile. Cookies are not used.

**Where things are kept** (the "user data" folder: `~/Library/Application Support/<name>` on macOS,
`%APPDATA%\<name>` on Windows, `~/.config/<name>` on Linux):

| Path | What |
| --- | --- |
| `desktop-settings.json` | The connection (the community's address, or "this computer") and the window state |
| `logs/desktop.log`, `logs/server.log` | Logs (**Help > Show Logs**); two files of at most 2 MB each. `server.log` stays empty in the community edition |
| `data/guild.sqlite` | Local edition only: the database of the installation. Back this up |
| `data/app-secret` | Local edition only: the generated key that encrypts stored API keys. Keep it with the database |

Uninstalling leaves this folder in place. The community edition keeps no lessons, accounts or progress on the
computer: only the browser profile of its window (the sign-in token, the theme).

**Network use.** The community edition talks to the community's server. The local edition talks only to its own
server on the loopback interface; its AI coach calls the Claude API when a key is connected. Chromium's spell checker downloads its dictionary from
Google's servers on Windows and Linux the first time it is needed (macOS uses the system's).

## Tests

```bash
npm test -w @guild/desktop            # unit tests: editions and packaging, navigation rules, addresses, settings, window state, request forwarding
npm run typecheck -w @guild/desktop
npm run smoke -w @guild/desktop       # launches the real app, both editions (needs "npm run build" first)
xvfb-run -a npm run smoke -w @guild/desktop                           # on Linux without a display
node scripts/smoke.mjs --edition=community                            # one edition only (or --edition=local)
node scripts/smoke.mjs --screenshots=/tmp/guild-desktop               # keep a screenshot of every screen
```

The smoke test compiles the shell itself, once per edition, drives the app with Playwright and uses temporary
profiles.

- **Community edition** (against a real server it starts from the product build): the first-run window asks only
  for the community's address and refuses bad ones, a request for "this computer" is refused by the main process,
  the community's sign-in screen appears in the hardened window, nothing is started or stored locally,
  `--standalone` is ignored, an unreachable community shows the "cannot connect" screen, and a build made with
  `GUILD_DESKTOP_SERVER_URL` opens that community directly with no connection window, menu item or bridge function.
- **Local edition:** the first run offers both choices, the embedded server answers `/api/health` on its random
  port, the sign-in screen through `app://guild`, a write and a server-sent event stream through the protocol,
  a second account being refused, the hardening rules above, a second launch that is still signed in, and
  `--server-url`.

When a run fails, the logs of every profile (`desktop.log`, `server.log`) are copied to `GUILD_SMOKE_ARTIFACTS`
(default: `guild-desktop-smoke-logs` in the temporary directory) before the profiles are deleted, and CI uploads
that folder.

To test against other builds than the repository's, set `GUILD_DESKTOP_SERVER_BUNDLE`, `GUILD_DESKTOP_WEB_DIST`
and `GUILD_DESKTOP_CONTENT_DIR` (honoured only when the app is not packaged, and by the packaging config).

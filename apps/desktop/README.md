# Desktop app

The product as standalone desktop software for macOS, Windows and Linux, built with Electron.

| | |
| --- | --- |
| ![First run: choose between this computer and a hosted community](docs/first-run.png) | ![The app running on its own embedded server](docs/standalone.png) |

It works in two ways, chosen on first run and changeable later under **File > Connection…** (macOS: the app menu):

- **Use it on this computer.** The app starts the product's own server inside its main process, on `127.0.0.1`
  and a port picked by the operating system. The database lives in the user data folder; the lesson library
  and the web build ship inside the app. No account anywhere else, no internet connection needed. The first
  account created becomes the administrator of this installation.
- **Connect to a community.** The app is a hardened window onto a server that someone hosts. Enter its address
  (https, or http on your own network); the app checks that a server of this product answers there before
  saving it.

## Run it from a checkout

Node 22.13 or newer. From the repository root:

```bash
npm ci                              # installs Electron too
npm run build                       # the web app and the server bundle the desktop app embeds
npm run start -w @guild/desktop     # compiles the shell (apps/desktop/dist) and opens the app
```

`npm run dev -w @guild/desktop` does the last two steps in one go. After changing only files under
`apps/desktop/src`, `npm run start -w @guild/desktop` is enough.

Command-line switches (for managed installs and tests; they apply to one run and store nothing):

| Switch | Effect |
| --- | --- |
| `--standalone` | Use this computer, skipping the first-run window |
| `--server-url=https://guild.example.com` | Connect to that community |
| `--user-data-dir=<folder>` | Keep settings, database and browser profile in that folder |

Linux, running as root or in a container (CI): add `--no-sandbox`, as for any Chromium-based app.

## Build installers

```bash
npm run dist -w @guild/desktop          # installers for the platform you are on, in apps/desktop/release/
npm run dist:mac -w @guild/desktop      # .dmg and .zip, arm64 and x64        (on macOS)
npm run dist:win -w @guild/desktop      # NSIS installer, x64 and arm64        (on Windows)
npm run dist:linux -w @guild/desktop    # AppImage, .deb and .tar.gz, x64      (on Linux)
npm run pack -w @guild/desktop          # the unpacked app only: fast, for checking what ships
```

Each of these builds the web app and the server first, then packages with
[electron-builder](https://www.electron.build) using `electron-builder.config.mjs`. Build each platform on that
platform (the `Desktop installers` workflow in `.github/workflows/desktop.yml` does exactly that on three
runners and attaches the installers to the run).

Before you publish:

- **Application id.** Set `GUILD_APP_ID` to an identifier under a domain you own (for example
  `com.example.guild.desktop`) for every build. It must never change after the first release.
- **Signing.** Unsigned builds work but macOS and Windows warn on first start. electron-builder signs when it
  finds the usual variables: `CSC_LINK` and `CSC_KEY_PASSWORD` (a Developer ID certificate) plus `APPLE_ID`,
  `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID` for notarization on macOS; `WIN_CSC_LINK` and
  `WIN_CSC_KEY_PASSWORD` on Windows.
- **Icons.** `resources/icon.png` and `resources/icons/` are rendered from the product's mark by
  `node apps/web/src/platform/tooling/generate-icons.mjs`; electron-builder derives `.icns` and `.ico` from them.
- **Version.** The installers carry the `version` of `apps/desktop/package.json`.

What ships:

```
app.asar              the compiled shell (dist/), a few kilobytes of JavaScript, HTML and CSS
resources/server/     apps/server/dist/server.mjs, the same single-file server a hosted community runs
resources/web/        apps/web/dist, the web app
resources/content/    the lesson library (tracks.json, curriculum/, lessons/)
```

There are no native modules: SQLite is `node:sqlite`, which is part of the Node inside Electron. That was
checked with Electron 45.8.2 (Node 24.24, SQLite 3.54 with FTS5); Electron is pinned to that exact version in
`package.json`. If you change it, run the smoke test below: it fails immediately if `node:sqlite` is missing.

## How it is put together

```
src/main/main.ts           lifecycle: single instance, the two modes, windows, IPC, shutdown
src/main/local-server.ts   starts the server bundle: startServer({ port: 0, standalone: true, dataDir, contentDir, webDist })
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

**One stable origin.** In standalone mode the window does not load `http://127.0.0.1:<port>`: the port is
different on every launch, and with it the origin, so everything the web app keeps in the browser profile
(the session, the theme) would be lost each time. Instead the window loads `app://guild/`, a custom protocol
whose handler passes every request to the local server and streams the answer back (server-sent events
included). The server already trusts that origin (`NATIVE_ORIGINS` in `apps/server/src/core/config.ts`). In
hosted mode the window loads the community's address directly.

**Hardening.** Every window runs with `contextIsolation`, `sandbox` and without Node integration or `<webview>`.
Navigation is restricted to the product's origin (and the shell's own pages); any other `http`, `https` or
`mailto` link opens in the system browser; everything else (`file:`, custom schemes) is refused. New windows
are never created. Permission requests are refused except copying to the clipboard and full screen. The
preload bridge (`window.guildDesktop`) exposes four facts (version, platform, mode, server address) and two
one-way requests (open the connection window, retry loading); IPC handlers check which window and which origin
a message comes from. Packaged builds switch off Electron's "run as Node", `NODE_OPTIONS` and inspector
fuses and load code only from `app.asar`.

**Sessions.** Inside the desktop app the web client signs in with a bearer token (it detects Electron), kept
in the app's own browser profile. Cookies are not used.

**Where things are kept** (the "user data" folder: `~/Library/Application Support/<name>` on macOS,
`%APPDATA%\<name>` on Windows, `~/.config/<name>` on Linux):

| Path | What |
| --- | --- |
| `data/guild.sqlite` | The database of the standalone installation: back this up |
| `data/app-secret` | The generated key that encrypts stored API keys: keep it with the database |
| `desktop-settings.json` | The connection choice and the window state |
| `logs/desktop.log`, `logs/server.log` | Logs (**Help > Show Logs**); two files of at most 2 MB each |

Uninstalling leaves this folder in place.

**Network use.** In standalone mode the app itself talks only to its own server on the loopback interface. The
AI coach calls the Claude API when a key is connected. Chromium's spell checker downloads its dictionary from
Google's servers on Windows and Linux the first time it is needed (macOS uses the system's).

## Tests

```bash
npm test -w @guild/desktop            # unit tests: navigation rules, addresses, settings, window state, request forwarding
npm run typecheck -w @guild/desktop
npm run smoke -w @guild/desktop       # launches the real app (needs "npm run build" first)
xvfb-run -a npm run smoke -w @guild/desktop                           # on Linux without a display
node scripts/smoke.mjs --screenshots=/tmp/guild-desktop               # keep a screenshot of every screen
```

The smoke test drives the app with Playwright and uses temporary profiles. It covers the first run (including
refused addresses), the embedded server answering `/api/health` on its random port, the sign-in screen through
`app://guild`, a write and a server-sent event stream through the protocol, the hardening rules above, a second
launch that is still signed in, the hosted mode, and the "cannot connect" screen.

To test against other builds than the repository's, set `GUILD_DESKTOP_SERVER_BUNDLE`, `GUILD_DESKTOP_WEB_DIST`
and `GUILD_DESKTOP_CONTENT_DIR` (honoured only when the app is not packaged, and by the packaging config).

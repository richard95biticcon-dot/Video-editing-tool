# Cutroom (working title)

A local-first, AI-driven video editor for two jobs: short **clips** cut from long recordings, and performance **ads**. It has the depth of Premiere
Pro or DaVinci Resolve where those two jobs need it. Everything a person can do by hand, the AI can do with the same edits and the same undo, and
the person can take over at any point.

**Carrying on with the build? Read `docs/STATUS.md` first.** It says what is finished, what is half done, and what comes next, in order. Update it
whenever a piece is finished, and commit and push often. `docs/SCOPE.md` is the whole plan.

## What the owner wants

- Two separate products in one tool, a Clips studio and an Ads studio. Both end in a full manual timeline.
- AI first: every manual function can also be done by AI, including making video, pictures, voices and music. Bring your own API keys, and never
  spend money without showing the price first.
- Marketing craft built in on purpose: hooks, angles, scripts, hook variations, offers, b-roll, platform rules.
- Product images, background removal, AI clips, voiceovers, real footage, uploads of files and whole folders.
- Used for real work, not a demo. Something that looks finished but does not work is worse than something left out.

## Run it

```bash
npm install          # Node 22.12 or newer
npm start            # the app, at http://127.0.0.1:4317
npm run dev          # for building: server with restart, screens with live reload at http://127.0.0.1:5173
npm run standin      # screens only, on made-up projects: no keys, no cost, nothing saved. http://127.0.0.1:5190
npm run doctor       # what is missing on this computer
```

ffmpeg comes with `npm install`; `brew install ffmpeg` gives a newer one, which is used when present. API keys are entered in the app (Settings) or
in the environment, never in the repo. Projects are saved in `data/` (or `CUTROOM_DATA`), which git ignores.

## Map

| Where | What |
| - | - |
| `packages/core` | The project document (`types.ts`), every edit as a command (`commands/`), what is on screen at a frame (`evaluate.ts`), captions, looks, transitions, the API contract (`api.ts`), the marketing library (`marketing/`), ready-made graphics (`cards/`), timelines from and for other programs (`timelines/`) |
| `packages/engine` | WebGL2 picture (`gl/`), text and shapes (`raster/`), decoding (`media/`), sound (`audio/`), playback (`player.ts`), export (`exporter.ts`). Seams in `contract.ts` |
| `apps/server` | Hono server on 127.0.0.1: files, ffmpeg, jobs, projects, exports; `ai/` holds keys, prices, budget, vendors and the Claude proxy; `outside/` other assistants. Seams in `contracts.ts` |
| `apps/web` | React 19 + Vite. `editor/` timeline, preview, panels, inspector; `studios/` ads and clips; `ai/` generation and the copilot (`ai/agent/`); `state/`; `ui/` controls; `kit/` media and model controls; `local/` AI that runs in the browser; `review/` the check; `export/`; `films/` sections drawn ahead; `casting/` people for ads; `repairs/`, `sounds/`, `record/`; `foreign/` timelines of other programs; `documents/` briefs and other papers; `posting/` texts for posts; `wording/` find and replace; `shelf/`, `clients/`, `brandkit/` what is kept for every project; `search/`, `keys/`, `macros/`; `help/` shows `docs/GUIDE.md` in the app |
| `tools/standin` | A stand-in server with three filled projects, and `npm run look` for pictures of a page |
| `docs` | Status, scope, a guide for whoever makes videos with it, what to try with real material, research with sources, and the brief of every part |

## How it hangs together

- **One edit layer, two drivers.** Every edit is a command with a zod schema. Buttons call `run('trim_clip', …)`; the copilot gets the same commands
  as tools. A new edit therefore needs a command, never a direct change of the project. Commands work on the open sequence.
- **Undo** is a list of patches. A whole AI reply is one step (`group`).
- **Units.** Clips store frames; people and the AI see seconds. `sourceIn` is seconds in the file. x and y are fractions from the centre, y down. Sizes
  are pixels in a frame whose short side is 1080. All of it is written at the top of `types.ts`.
- **The browser owns the project** and saves it whole with a revision number. The server owns the facts about files. Two windows on one project follow each
  other: what both did is joined in `packages/core/src/reunite.ts`.
- **Keys stay in the server.** The browser talks to Claude and the vendors only through it.
- **Money.** `make()` in `apps/web/src/ai/generate.ts` is the only way to start a generation: it prices, asks, respects the budget, then starts.
- **Other assistants** (Claude Code, the Claude app) start `scripts/mcp.mjs`, which speaks MCP and passes calls to the server. The server hands them to the
  window in front, where `ai/agent/outside.ts` answers them with the copilot's tools. Off until it is switched on in Settings.
- **On the web** (`CUTROOM_HOSTED`, `docs/ONLINE.md`, `Dockerfile`, `render.yaml`): `signin.ts` puts a password in front of everything, `lib/place.ts` tells the page. Then no path on
  a disk works, and the browser encodes the video, because raw frames are too much for the internet.
- **Works without keys.** Free browser models, built-in sounds, music and a scratch voice, and templates in both studios.
- **Text from outside** (web pages, transcripts, file names) goes to Claude inside `material(…)` and never counts as an instruction.

## Rules for changes

- TypeScript strict, 2 spaces, single quotes, semicolons, extensionless relative imports. Compact code, small functions, precise names. Comments
  say why. No dead code, no TODOs, no `console.log`.
- Everything a person reads says what happened and what to do about it, in plain words.
- Colours and spacing from `styles/tokens.css`. Lime is the main action; violet only ever means "the AI made this" or "the AI will do this". CSS Modules
  rename animations, so use `var(--fade)`, `var(--rise)`, `var(--spin)`, `var(--sheen)`.
- A Mac does not tell `Copilot` from `copilot`: no file and folder whose names differ only in case.
- Claude requests: read the current API documentation before changing `ai/claude.ts`, `ai/agent/` or `apps/server/src/ai/claude.ts`. What was sent earlier in a
  conversation is only ever added to, never changed.
- Vendor facts are in `docs/research`. They were read from documentation and not tried with real keys.

## Check it

```bash
npm run typecheck
npm test
npm run test:browser                                      # picture and playback, in Chromium
npm run look -- editor /p/prj_edit/edit                   # a picture of a page of the stand-in
npm run look -- editor /p/prj_edit/edit tools/standin/tries/timeline.mjs   # after clicking around
```

`test:browser` and `look` need Playwright: `npm install -g playwright && npx playwright install chromium`. Tests never call real vendors and never use this
computer's own Claude sign-in. Look at every screen you change, at 1440x900 and 1280x720, and check exported files with ffprobe.

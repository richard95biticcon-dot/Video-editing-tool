# Brief for everyone building screens in apps/web

Read `common.md` in this folder first (rules, style, verify for real, report). Then look around: `apps/web/src/ui` (all controls),
`src/state` (project, app, view, uploads, tasks, transport), `src/lib`, `src/editor/properties.ts`, `src/ai/generate.ts`,
`src/ai/claude.ts`, `packages/core/src/index.ts` and the command files in `packages/core/src/commands` (each command's zod schema
says exactly what it takes). Read an existing screen for the house style, e.g. `src/home/Home.tsx` with its `.module.css`,
`src/editor/preview/Preview.tsx`, `src/editor/timeline/Toolbar.tsx`.

## How the app hangs together
- Every edit is a command: `run('set_clip', { clipIds, opacity: 0.5 })` from `state/project`. It is typed, undoable, autosaved, and the AI
  calls the very same commands. Never change the project any other way. If an edit you need has no command, tell the coordinator.
  `run` shows the error itself and returns null; with `strict: true` it throws. `runTogether(title, (o) => …)` / `runEdits(title, edits)`
  make several commands one undo step. Sliders and typing use `liveEdit(key, edits)` + `endLive()`, or `useProperty` for clip properties.
- Reading: `useProject(selector)`, `useSequence(selector)`, `useProjectStore`, `useSelectedClips()`. Select narrowly and return stable values
  from selectors (derive with useMemo), because the project changes many times a second while something is dragged.
- Times shown to people are in seconds; clips store frames. `state/transport` has the playhead (`seek`, `currentFrame`, `currentSeconds`).
- Making media with AI, always through `make()` / `makeAndWait()` in `src/ai/generate.ts`: it picks a model, shows or asks the price, respects the
  budget, and also runs the free in-browser models. Put the price on the button when you can (`estimate()`), and pass it as `approvedUsd`.
  Text and ideas come from `ask()` in `src/ai/claude.ts` (structured output with a zod schema; `onItems` lets results appear one by one).
- Everything must be usable without any key: a local or template way first, with a quiet hint about what a key adds. A missing key is
  an `ApiFailure` with code `no_key`; `showError(error)` then offers the settings page.
- Files: `pickAndImport`, `importFiles`, `filesFromDrop` in `state/uploads`. Dragging inside the app: `lib/drag.ts`.
- Pointer drags: `dragPointer` in `lib/pointer.ts`. Media drawing: `usePeaks`, `useSheet` in `lib/media.ts`.
- Fonts: `src/fonts.ts`. Icons: lucide-react only. Radix pieces only through `src/ui`.

## Look and feel
Dense, calm, professional: dark charcoal surfaces, 12px Inter, hairlines instead of boxes in boxes, sentence case, no emoji, no gradients for
decoration. Lime (`--accent`) = the main action and selection. Violet (`--ai`) means one thing only: the AI made this, or this button makes the
AI do something. Use tokens from `styles/tokens.css`, never raw colours. CSS Modules, one per component or feature. Shared animations only
through `var(--fade)`, `var(--rise)`, `var(--spin)`, `var(--sheen)`. Labels say what happens ("Cut out the pauses"), not jargon alone; when a term
professionals know exists, show it too. Every control has a tooltip or label, works with the keyboard, and shows its disabled reason. Think of
empty, loading, error, very long names, 300 items, and a panel only 260px wide. Shortcuts in tooltips and menus are written like
"mod+shift+z". Text people read is short: what it is, what it does for them. If something is not possible, say why and what to do.

## Your own copy of the app
`npm run standin -- <server port> <web port>` (run it in the background) starts the app against a stand-in server
with three filled projects: http://127.0.0.1:<web port>/p/prj_edit/edit, /p/prj_ad/ads, /p/prj_clip/clips.
It fakes uploads (really probed), prices, generations (done after about 3 s, a prompt containing "fail" fails), voices, stock, product pages,
settings, transcripts, analysis. Claude is scripted: put `replies/<purpose>.json` into tools/standin (an object = structured answer, an array =
turns); the last request it got is saved as `.work/last-<purpose>.json`, so you can check what you send. Projects live in memory and reset when
the server restarts.
`npm run look -- <picture name> <path> [script.mjs]` with env `BASE=http://127.0.0.1:<web port>` and `SIZE=1440x900` opens it in Chromium, prints page
errors and saves `tools/standin/.work/shots/<name>.png`. A script is `export default async (page, shot) => { … }` (see tools/standin/tries). Look at
your pictures with the Read tool, critically, as a designer would, and fix what looks off. Click everything you build at least once in the real
page, including undo afterwards. Test at 1440x900 and 1280x720.

Other people are writing neighbouring files in the same checkout at the same moment. If the page shows an error from a file that is not
yours, wait a minute and try again. `npx tsc -p apps/web --noEmit` must be clean for your files.
Put logic that can be wrong into plain functions with a small vitest file. No snapshot tests, no tests that only restate the code.

## Ready-made pieces: use them, do not build your own
- `src/kit`: `Thumb` (any media as a small picture, scrubs on hover, shows progress and errors), `pickAsset` / `pickAssets` (library dialog with upload),
  `AssetSlot`, `AssetRow` (media in forms, take drops), `useDrop` (library media, files and folders), `TextSample`, `CaptionSample` (style previews),
  `ModelSelect`, `ModelSettings`, `useModel`, `priceTag`, `NeedsKey`, `VoicePicker`, `useVoices`, `useEstimate`, `MakeButton` (a button with its price on it).
- `src/ai/actions.ts`: `ensureTranscripts`, `ensureFaces`, `measure`, `captionTimeline`, `tightenSpeech`, `followPeople`, `removeBackground`, `remakeClip`
  (runs any AI model on the media of one clip and swaps the result in).
- `src/ai/generate.ts`: `make`, `makeMany` (one question for the total price of several), `estimate`, `canMake`, `modelsFor`.
If one of them is wrong or lacks something small, tell the coordinator ("main") with the exact change you want and work on; do not fork it.

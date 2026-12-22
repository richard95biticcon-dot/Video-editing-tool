# Status

Updated 22 December 2026. Read this first when carrying on, and update it whenever a piece is finished.

**In one line:** the foundations, the timeline editor and most of the engine and server are written; the panels, both studios and the copilot
window are being finished; nothing has been run end to end with real footage and real keys yet.

## Parts

Done = written, tested, and looked at in the page. Half = files are there, but not finished or not connected. None = not started.

| Part | State | What is missing | Brief |
| - | - | - | - |
| Project document, 90 edit commands, undo, captions, looks, transitions (`packages/core`) | Done | | |
| Marketing library: 79 hooks, 24 angles, 18 structures, 49 shots, 25 calls to action, 17 placements, 65 rules (`packages/core/src/marketing`) | Done | | |
| App frame, home, timeline, preview controls, menus, shortcuts, tasks, undo history (`apps/web/src/editor`, `state`, `ui`, `kit`) | Done | | ui |
| Prices, approval, budget, generating, remaking a clip (`apps/web/src/ai/generate.ts`, `actions.ts`) | Done | Not tried in the page yet | |
| Picture engine (`packages/engine/src/gl`, `raster`) | Half | Last checks; then connect it in `packages/engine/src/index.ts` | |
| Decoding, sound, playback, export (`packages/engine/src/media`, `audio`, `player.ts`, `exporter.ts`) | Half | Last checks; then connect it in `packages/engine/src/index.ts` and `editor/preview/player.ts` | |
| Media server: imports, folders, proxies, projects, jobs, exports (`apps/server/src`) | Half | `scripts/start.mjs`, `scripts/doctor.mjs`, last tests | |
| AI vendors, keys, spend, Claude proxy, built-in sounds, music and scratch voice (`apps/server/src/ai`) | Half | Connecting the parts in the routes, tests against mocks | |
| Inspector (`editor/inspector`) | Half | Several sections | inspector |
| Media, text, elements, effects, transitions and audio panels, brand kit (`editor/panels`, `brandkit`) | Half | Brand kit is done, media is close, the others are not started | panels |
| Clips studio, transcript, captions (`studios/clips`, `editor/panels/transcript`) | Half | Studio pages, captions panel | clips |
| Ads studio (`studios/ads`) | Half | The craft (hook and script scoring, patterns) is there, the pages are not | ads |
| Settings, export window, check before export (`settings`, `export`, `review`) | Half | The check is close, the two windows are not started | settings-export |
| AI that runs in the browser: cut-outs, faces, speech to text (`local`) | Half | Plain backdrops are done, the models are not connected | local |
| Copilot: tools, prompt, conversation (`apps/web/src/ai/agent`) | Half | The window (`ai/Copilot.tsx`), a `check_video` tool that calls `reviewSequence` | |
| Generate panel (`editor/panels/GeneratePanel.tsx`) | None | | |
| `docs/SCOPE.md` | None | | |

## Next, in this order

1. Finish the half-done parts above. For each: read its brief, look at the files, finish, test, look at it in the page.
2. Connect the engine: `packages/engine/src/index.ts` exports `createCompositor`, `cubeLut`, `loadFonts` (from `gl`), `createPlayer({ canvas, mediaUrl })`,
   `renderStills`, `contactSheet`, `assetSheet`, `exportFrames`, `renderMix`, `encodeWav`, `measureLoudness`. `editor/preview/player.ts` then finds
   `createPlayer` by itself. `gl/grade.ts` should use `toneCurve` from core.
3. Copilot window and Generate panel.
4. The whole way with real files, in the real app: import a folder, cut, caption, reframe, export, check the file with ffprobe. Then an ad and a set of
   clips from a long recording. Then the same with real keys, starting with the cheapest models.
5. `docs/SCOPE.md`, and this file.

## Known gaps

- Nothing has been tried with real vendor keys. Requests follow the vendors' documentation and pass against mocks.
- Never run on a real Mac yet. What was checked: every dependency has Mac builds, ffmpeg is found in the Homebrew folders, and no two names differ only
  in case.
- Changing a script does not change ads already built from it; building again makes a second version.
- Your own fonts cannot be added yet.

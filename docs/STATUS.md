# Status

Updated 22 December 2026. Read this first when carrying on, and update it whenever a piece is finished.

**In one line:** the whole tool is there and works from start to finish on a Linux computer without any key: a recording becomes finished clips, a
product becomes a set of ads, both open in the editor, and exported files are right. What nobody has done yet is run it on a Mac and with real API keys.

`docs/SCOPE.md` is the whole plan with its phases. `docs/FEATURES.md` lists every feature with its state.

## Parts

All of these are written, tested, and looked at in the page. "Not tried" is what to look at first when something goes wrong.

| Part | Where | Not tried, or known to be missing |
| - | - | - |
| Project document, 87 edits, undo, captions, looks, transitions, building ads and clips | `packages/core` | |
| Marketing library: 79 hooks, 24 angles, 18 structures, 49 shots, 25 calls to action, 17 placements, 65 rules | `packages/core/src/marketing` | Rules and placements are of December 2026 and age |
| Picture engine, decoding, sound, playback, export | `packages/engine` | Only tried with software graphics, where an export runs at 3 to 11 frames a second. A real graphics card should be far quicker, but nobody has measured it |
| Media server: files, folders, smooth copies, projects, tasks, exports | `apps/server/src` | macOS and Windows |
| Keys, prices, limits, 72 models of 9 services, the Claude proxy, built-in sounds, music and scratch voice | `apps/server/src/ai` | Every real service. Requests follow the documentation and pass against strict stand-ins |
| Free models in the browser: words, people, faces, plain backgrounds, cut out by click | `apps/web/src/local` | Words (Whisper) and click cut-outs need downloads that were blocked here |
| Timeline, preview, shortcuts, menus | `apps/web/src/editor` | |
| Inspector | `apps/web/src/editor/inspector` | Lip sync, clean voice, restyle and sharpen with a real result |
| Media, text, elements, effects, transitions, audio, script and captions panels, brand kit | `apps/web/src/editor/panels`, `brandkit` | The microphone |
| Clips studio | `apps/web/src/studios/clips` | A recording longer than five minutes in the real app |
| Ads studio | `apps/web/src/studios/ads` | AI presenters and AI video in the storyboard |
| Copilot, generating, the price question | `apps/web/src/ai` | The real Claude. It was tried with scripted replies |
| Settings, export window, check before export | `apps/web/src/settings`, `export`, `review` | Opening the exported timeline in Premiere or Resolve |

## Next, in this order

1. **First run on the MacBook.** `npm install`, `npm start`, import a real folder, cut, export. Write down here what differs from Linux: the free voice uses
   the Mac's own `say`, ffmpeg can use the Mac's video chip, and the preview and export use its graphics card.
2. **Each service once, with its cheapest model**, starting with Claude, then ElevenLabs, then fal. Tick them off in the table "What makes what" in
   `docs/SCOPE.md`. A wrong field shows up as a failed task with the service's own message; the requests are in `apps/server/src/ai/vendors`.
3. **A real recording of an hour** through the Clips studio, and **a real product** through the Ads studio.
4. The features marked "Partly" and "must" in `docs/FEATURES.md`, then phase 9 in `docs/SCOPE.md`.
5. Post texts per platform and a results table for ads: started, not connected, in `docs/drafts/ads`.

## Known gaps

**Editing**
- Changing a script does not change ads that were built from it. "Build it again" does.
- A result of the AI goes into its clip only while the page stays open. Otherwise it is in the library.
- Free models in the browser look at a whole file, also when the clip uses a part of it. Finding people is the exception.
- `set_speed` leaves linked sound alone. There is no edit for the times of single caption words, and none for changing one shape into another.
- A split screen made for one shape has to be cropped again in another. Speakers cannot be renamed.
- The script panel reads the timeline, not single library files.
- Playing backwards and faster than four times is silent.

**Media**
- Tiled HEIC pictures from an iPhone are refused, with the reason. Export them as JPEG first.
- 5.1 sound is mixed to stereo with a quieter centre.
- `.cube` files that hold both a curve and a cube are refused.

**Export**
- When the server stops during an export, start it again from the export window.
- Finished files can be downloaded and copied, not deleted, from the app.

**AI and money**
- Hedra and HeyGen have models without a published price. The app always asks before using them.
- Two HeyGen prices are worked out from other prices, see `docs/research/vendor-apis.md`.
- Deleting a clip that is still being made does not stop the work or its cost. Cancel it in the task list.
- If the server stops while a service is answering, the task ends as "unknown" and the money is not in the list of costs.
- Requests to the services ignore a proxy set in the environment.

## Trying it without keys

```bash
npm run standin     # http://127.0.0.1:5190, three filled projects, made-up results
```

The real app against pretend services, with any key of eight or more characters (`trial:12345678` for Hedra):

```bash
npx tsx apps/server/src/ai/mock.ts
```

```bash
CUTROOM_VENDORS_URL=http://127.0.0.1:4390 CUTROOM_ALLOW_HOSTS=127.0.0.1:4390 CUTROOM_DATA=/tmp/cutroom-trial npm start
```

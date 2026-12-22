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
| Free models in the browser: words, people, faces, plain backgrounds, cut out by click | `apps/web/src/local` | Words (Whisper) ran here with the smallest model on 47 seconds of real speech; the app downloads the next size up. People cut-outs have soft edges and fail on a white backdrop |
| Timeline, preview, shortcuts, menus | `apps/web/src/editor` | |
| Inspector | `apps/web/src/editor/inspector` | Lip sync, clean voice, restyle and sharpen with a real result |
| Media, text, elements, effects, transitions, audio, script and captions panels, brand kit | `apps/web/src/editor/panels`, `brandkit` | The microphone |
| Clips studio | `apps/web/src/studios/clips` | A real conversation of an hour. An hour of test picture with 8,665 words went well, see below |
| Ads studio | `apps/web/src/studios/ads` | AI presenters and AI video in the storyboard. AI pictures for the cards are always 9:16 |
| Copilot, generating, the price question | `apps/web/src/ai` | The real Claude. It was tried with scripted replies. The first message of a conversation costs about 12 cents, later ones much less |
| Other assistants (MCP): Claude Code or the Claude app work in the open project | `scripts/mcp.mjs`, `apps/server/src/outside`, `apps/web/src/ai/agent/outside.ts` | Claude Code connects. A whole conversation with it, and the Claude app, were not tried |
| Settings, export window, check before export | `apps/web/src/settings`, `export`, `review` | Opening the exported timeline in Premiere or Resolve |

## The second round (phase 9)

Eight parts, described in `docs/briefs/second-round.md`, and some that came up on the way. "Finished" means: tested, and looked at in the page, by hand and
through the edits.

| Part | Where | State |
| - | - | - |
| A. Ready-made graphics: comments, reviews, chats, countdowns, prices, sound waves; before and after; clips from recordings that are only sound | `core/src/cards`, `engine/src/raster/cards` | Finished |
| C. Own styles, looks, pieces and brand kits for every project; templates; versions with a name | `core/src/shelf.ts`, `server/src/shelf.ts`, `web/src/shelf`, `web/src/home` | Finished |
| A whole project as one file, to keep it or to take it to another computer | `server/src/pack.ts`, `tar.ts`, `web/src/pack` | Finished |
| H. Better sound, music that fits, several cameras of one event | `core/src/cameras.ts`, `cutsound.ts`, `web/src/editor/cameras`, `web/src/ai/sound.ts` | Finished, with made-up voices and cameras |
| Camera and screen: a recording with a small camera picture in it, shown as two large parts | `core/src/pieces.ts`, `commands/seam.ts`, `web/src/local/inset.ts`, `web/src/editor/cameraScreen.ts` | Finished |
| B. Recording camera and screen, prompter, messages when something is done | `web/src/record`, `web/src/notify` | Finished, with a pretend camera |
| D. Own keys, search for everything the app can do, more timeline tools, clip list | `web/src/keys`, `web/src/search`, `core/src/commands/tools.ts` | Finished |
| E. Speakers, captions per speaker, bleep, first cut from the transcript | `core/src/speakers.ts`, `paper.ts`, `web/src/editor/paper` | Finished |
| F. Follow something, hide faces, steady, match colours, scopes | `core/src/follow.ts`, `steady.ts`, `web/src/ai/seeing.ts`, `web/src/local` | Finished. The face finder has not seen a real face here |
| G. More versions of an ad at once, tables, post texts, results that come back | `core/src/versions.ts`, `fill.ts`, `results.ts`, `web/src/editor/versions`, `table` | Finished |
| Library: colours, saved searches, doubles, what each file is | `core/src/commands/finding.ts`, `web/src/editor/panels/media` | Finished. Claude's look at the files only with a pretend answer |

## Under way: the third round

Four parts, described in `docs/briefs/third-round.md`. Their code is in the repository as far as it is written.

| Part | Where | State |
| - | - | - |
| K. Photoshop files as layers, products kept for every project, links to shared folders | `server/src`, `web/src/shelf`, `web/src/editor/panels/media` | Being written |
| L. Titles that change together, words behind the person, music that fits, cover pictures, studio voice | `web/src/editor/panels/text`, `web/src/export` | Being written |
| M. A page for the client, notes that come back, what changed, comparing takes | `web/src/notes`, `server/src` | Being written |
| N. Say it differently, make only the bad seconds again, another language, takes for a script | `web/src/ai` | Being written |

## Next, in this order

1. **First run on the MacBook.** `npm install`, `npm start`, import a real folder, cut, export. Write down here what differs from Linux: the free voice uses
   the Mac's own `say`, ffmpeg can use the Mac's video chip, and the preview and export use its graphics card.
2. **Each service once, with its cheapest model**, starting with Claude, then ElevenLabs, then fal. Tick them off in the table "What makes what" in
   `docs/SCOPE.md`. A wrong field shows up as a failed task with the service's own message; the requests are in `apps/server/src/ai/vendors`.
3. **A real recording of an hour** through the Clips studio (a test picture of an hour went well), and **a real product** through the Ads studio.
4. The features marked "Partly" and "must" in `docs/FEATURES.md`, then phase 9 in `docs/SCOPE.md`.

## Last full check, 22 December 2026

On Linux, without a graphics card and without real keys:
- All 1479 tests, the types, and every test in the browser pass.
- Clips: a talk of 4:51 became three clips, exported as 1080x1920 H.264 at -14 LUFS.
- Ads: six files became five ads of 33 seconds with the person kept in the picture. One was exported and checked.
- With pretend services: keys, reading a product page, five voices, five pictures with the price asked first, three ads, a copilot message.
- One hour, 1080p, 5.9 GB, 8,665 words: 24 moments in half a second, four clips, and a clip from minute 47 that is exact to the frame. With the whole hour
  on the timeline, 578 cuts and 3,849 captions, every action answers at once. What made it slow before: styles without a place and `inherit`, see
  `highlight.css` and `timeline.module.css`. The small copy took 13 minutes here; one can work while it is made.
- Free transcription: 88 of 88 words. transformers.js 4.3 gives words the time of the next one; `onTime` in `apps/web/src/local/speech.ts` corrects it.

## Known gaps

**Editing**
- The copilot has no edit for putting one timeline inside another; pasting does it by hand.
- The captions panel has no AI for emphasis, shortening or translating inside it. Ask the copilot.
- Undo takes a recorded voice off the timeline; the file stays in the library. A picture or voice that arrives on an empty ad card is outside undo.
- Changing a script does not change ads that were built from it. "Build it again" does.
- A result of the AI goes into its clip only while the page stays open. Otherwise it is in the library.
- Free models in the browser look at a whole file, also when the clip uses a part of it. Finding people is the exception: it looks at the chosen moments.
- `set_speed` leaves linked sound alone. There is no edit for the times of single caption words, and none for changing one shape into another.
- The camera picture of a stream is found by its straight edges. A round one, and one without a border in a game, needs the free face model, or two drags.
- The script panel reads the timeline, not single library files.
- Playing backwards and faster than four times is silent.

**Media**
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

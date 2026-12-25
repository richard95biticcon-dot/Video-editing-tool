# Status

Updated 25 December 2026. Read this first when carrying on, and update it whenever a piece is finished.

**In one line:** the whole tool is there and works from start to finish on a Linux computer without any key: a recording becomes finished clips, a
product becomes a set of ads, both open in the editor, and exported files are right. What nobody has done yet is run it on a Mac and with real API keys.

`docs/SCOPE.md` is the whole plan with its phases. `docs/FEATURES.md` lists every feature with its state.

## Parts

All of these are written, tested, and looked at in the page. "Not tried" is what to look at first when something goes wrong.

| Part | Where | Not tried, or known to be missing |
| - | - | - |
| Project document, 219 edits, undo, captions, looks, transitions, building ads and clips | `packages/core` | |
| Marketing library: 79 hooks, 25 angles, 20 structures, 49 shots, 25 calls to action, 17 placements, 65 rules | `packages/core/src/marketing` | Rules and placements are of December 2026 and age |
| Picture engine, decoding, sound, playback, export | `packages/engine` | Only tried with software graphics, where an export runs at 3 to 11 frames a second. A real graphics card should be far quicker, but nobody has measured it |
| Media server: files, folders, smooth copies, projects, tasks, exports | `apps/server/src` | macOS and Windows, see "The seventh round" for what was done for a Mac without one |
| Keys, prices, limits, 90 models (79 of six services, 11 free ones on this computer), the Claude proxy, built-in sounds, music and scratch voice | `apps/server/src/ai` | Every real service. Requests follow the documentation and pass against strict stand-ins |
| Free models in the browser: words, people, faces, plain backgrounds, anything somebody clicks on | `apps/web/src/local` | Words (Whisper) ran here with the smallest model, which leaves whole sentences out of a noisy recording. The next size up, which the app downloads, was asked by itself: it left nothing out of four made-up minutes, with a clean sound and with the noisy one of a camera. People cut-outs have soft edges and fail on a white backdrop |
| Timeline, preview, shortcuts, menus | `apps/web/src/editor` | |
| Inspector | `apps/web/src/editor/inspector` | Lip sync, clean voice, restyle and sharpen with a real result |
| Media, text, elements, effects, transitions, audio, script and captions panels, brand kit | `apps/web/src/editor/panels`, `brandkit` | The microphone |
| Clips studio | `apps/web/src/studios/clips` | A real conversation of an hour. An hour of test picture with 8,665 words went well, see below |
| Ads studio | `apps/web/src/studios/ads` | AI video in the storyboard with a real service. AI pictures for the cards are always 9:16 |
| Copilot, generating, the price question | `apps/web/src/ai` | The real Claude. It was tried with scripted replies. The first message of a conversation costs about 12 cents, later ones much less |
| Other assistants (MCP): Claude Code or the Claude app work in the open project | `scripts/mcp.mjs`, `apps/server/src/outside`, `apps/web/src/ai/agent/outside.ts` | Claude Code connects. A whole conversation with it, and the Claude app, were not tried |
| Settings, export window, check before export | `apps/web/src/settings`, `export`, `review` | Opening the exported timeline in Premiere or Resolve |

## On the web

One copy for every computer: `docs/ONLINE.md`. It has a password, and was used from two separate browsers through https with only what the container holds: sign in, upload, edit,
play, export, open the same project in the second browser, sign out. The container was built and used the same way with one processor and 2 GB of memory, but with the ffmpeg of npm: the one of Debian could not be downloaded here. All 6,661 tests
passed. Not tried: Render itself, uploads of many gigabytes there, and a slow connection. An upload that
breaks off starts again from the beginning.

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

## The third round

Four parts, described in `docs/briefs/third-round.md`. "Finished" as above.

| Part | Where | State |
| - | - | - |
| K. Photoshop files as layers, products kept for every project, links to shared folders and podcasts | `server/src/layers.ts`, `sharing.ts`, `feed.ts`, `web/src/shelf`, `web/src/editor/panels/media/layers` | Finished. No file saved by a real design program and no real sharing link was tried |
| L. Titles that change together, words behind the person, music that fits, cover pictures, studio voice | `web/src/editor/panels/text`, `web/src/editor/cover`, `core/src/commands/{styles,behind,music,cover,studioVoice}.ts` | Finished, with made-up people, voices and songs. Nobody has judged it by ear |
| M. A page for the client, notes that come back, what changed, comparing takes, who did what | `server/src/page`, `web/src/{notes,compare,takes}`, `core/src/commands/{notes,compare,alternates}.ts` | Finished. The page was opened as a file at desktop and phone size, not on a real phone |
| N. Say it differently, make only the bad seconds again, another language, takes for a script | `web/src/ai/{repair,dub}.ts`, `web/src/editor/dub`, `core/src/{repair,dub,recorded}.ts` | Finished, with pretend services |

## The fourth round

Described in `docs/briefs/fourth-round.md`.

| Part | Where | State |
| - | - | - |
| O. Stickers, drawn marks, sign-offs, charts, a scene from a description | `web/src/editor/panels/elements`, `core/src/{cards,readyScenes.ts}`, `engine/src/raster/stickers` | Finished. Words typed inside an opened scene do not move its other pieces, and the running band of words stops after 16 seconds |
| P. Clients kept apart, layouts, learned rules, macros, trimming with both pictures, reference stills | `web/src/{clients,macros}`, `web/src/editor/{layouts,trim,stills}` | Finished. Whether the real Claude proposes rules at the right moment is not known |
| Q. A shot between two shots, longer shots, takes in one place, a sound for a picture; painting beyond the edges, taking something out; like another video, built like another ad | `web/src/ai/{onward,like,manner,beyond}.ts`, `core/src/{onward,pace,beats}.ts`, `core/src/commands/{onward,alternates}.ts` | Finished, with pretend services. The documentation of fal could not be opened from here: the fields of these models come from what a search shows of its pages, see `docs/research/vendor-apis.md` |
| R. Drawn masks, a clip inside another, something laid on a screen, correcting one place | `core/src/{inside,surface,follow}.ts`, `web/src/local/{plane,planeFilm,snap}.ts`, `web/src/editor/preview/{drawing,mark,place}.ts`, `web/src/editor/inspector/{Mask,Surface}.tsx` | Finished |
| R. Less noise, no flicker, smooth slow motion; as effects: less noise, smoother skin, a straighter lens | `server/src/ai/local/{noise,steady,repair}.ts`, `web/src/repairs`, `engine/src/gl/effects.ts` | Finished. Tried on films spoiled on purpose, not on real dark or flickering footage |

## The fifth round

Described in `docs/briefs/fifth-round.md`.

| Part | Where | State |
| - | - | - |
| One timeline inside another and apart again; the smooth cut; own caption styles in the studios; every shape can become any other | `core/src/commands/nesting.ts`, `core/src/jumps.ts`, `engine/src/gl/flow.ts`, `web/src/editor/panels/captions/UsualCaptions.tsx` | Finished |
| S. Exports that carry on after a reload, a crash or a stopped server, and in a hidden tab; the list of finished files; heavy sections drawn ahead | `web/src/{export,films}`, `server/src/{exporter,awake,remover}.ts`, `core/src/sections.ts` | Finished. Interrupted exports were compared with undisturbed ones: a master copy is the same byte for byte. That a Mac stays awake meanwhile was not tried on one |
| T. Groups in the mixer; timelines from and for Premiere, Resolve and Final Cut; what was changed in one that comes back; missing files | `core/src/buses.ts`, `core/src/timelines`, `core/src/commands/timelines.ts`, `web/src/foreign` | Finished. No file that one of these programs wrote was at hand, and none of ours was opened in them |
| U. Colours that a look leaves alone, times of single caption words, going over captions with Claude, system messages when an assistant waits | `core/src/{kept,strong}.ts`, `engine/src/gl/grade.ts`, `web/src/editor/inspector/{Kept,WordTimes}.tsx`, `web/src/editor/panels/captions/GoOver.tsx`, `web/src/notify` | Finished, with a pretend Claude |
| V. Framing that switches between whoever speaks and both people, with captions that go to the right half | `core/src/{floor,seams,reframe}.ts` | Finished, tried with drawn faces only |
| V. Speaking to the copilot instead of typing | `web/src/ai/chat/voice.ts` | Finished, with a pretend microphone and a pretend model. Not tried: the speech model on short commands, Safari and Firefox. Its keys can clash on a Mac and can be changed in Settings |
| V. The same words in another voice; a recording taken apart into voice, music and effects. What comes back late is measured and put in step | `web/src/ai/newSound.ts`, `core/src/{align,sameSound}.ts`, `core/src/commands/parts.ts` | Finished, with pretend services. Fields as in Q |
| V. Cutting anything out of a video by clicking on it, correcting it with more clicks, and putting words behind it | `web/src/local/{thing,outline,fit,portrait}.ts`, `web/src/ai/{cutOut,behind}.ts`, `web/src/editor/inspector/{CutOut,Points}.tsx` | Finished, with the real model. On four made-up films whose outlines are known, 1 to 6 % of the thing were wrong on average. No real footage of a hand with a product was tried |
| W. Somebody in front of the camera, made up or from a photo, who holds, uses or wears the product: compared with the real product, put right, and then saying the lines of the ad. Nobody who exists is shown without having agreed | `web/src/casting`, `web/src/studios/ads/media/{PresenterShot,speaking,card}.ts*`, `web/src/ai/agent/casting.ts`, `core/src/filmed.ts` | Finished, with pretend services: a person, three spoken lines, the ad and its exported file. Not known: how well real models keep a label and draw hands, and what they refuse |
| W. A review of the server and the copilot against hostile files, pages and names. Ten findings, each fixed and with a test: names that posed as messages of the app, small sums that added up without a question, addresses nobody had named, playlists and huge tables inside media files, addresses in another spelling, and what the developer mode handed out | `server/src/{guard,ffmpeg,fontfile,heif,remover,pack}.ts`, `web/src/ai/{generate,claude}.ts`, `web/src/ai/agent/{addresses,showing,reading}.ts`, `core/src/describe.ts` | Finished. Whether the real Claude would obey a text hidden in a file was not tried; the prices and the questions hold either way |

## The sixth round: used for real jobs

Two people who had never seen the app made something with it from start to finish: ads for a bottle out of two photos and two films, and clips out of an episode of a
podcast. What stopped them, or came out wrong, became the parts V to Z in `docs/briefs/sixth-round.md`. After that a pretend Claude did seven jobs in the copilot, twice,
and one timeline was cut only by hand, the way somebody from Premiere would.

| Part | Where | State |
| - | - | - |
| V. Laughs stay when pauses go, cuts land on changes of camera, moments end after the laugh. Who is who: say once whose face it is, and framing and labels go by it. "Split" fills the frame when one person is shown alone. Clips without a key: own transcripts, moments by hand | `core/src/{reactions,glimpses,who,floor}.ts`, `web/src/editor/who`, `web/src/studios/clips/WhoSpeaks.tsx` | Finished, on made-up people |
| W. One look for all clips in the colours of the brand, and handing it on to finished ones. "Make again" names what would be lost. Subtitle files for reading. Chapters in the file. Even voices from one passage to the next. "Cut on paper" keeps shape and length | `core/src/{headlines,clipWork,subtitleLines,chapters,levels}.ts`, `core/src/commands/{headline,clipLook,renewClips}.ts`, `web/src/studios/clips` | Finished. YouTube's rule for chapters is noted with its source; no video was uploaded |
| X. The ads page: what is out of date is renewed in its place, work by hand is asked about first, prices stand on every button behind which Claude writes, a dropped folder is sorted, waiting has a reason | `core/src/built.ts`, `core/src/commands/renew.ts`, `web/src/studios/ads`, `web/src/state/tasks.ts` | Finished |
| Y. Picture and timeline as everybody knows them: double clicks, handles beside small things, replacing a clip, undo on the open timeline, places the apps cover, messages that stay out of the way, windows of 1280x720 | `web/src/editor`, `core/src/{pairs,waiting,again}.ts`, `core/src/history.ts` | Finished |
| Z. Everything can be read: what a picture looks like is measured, and letters, buttons, logos and captions go by it. Product shots and closing cards are arranged by one rule in every shape | `core/src/{tones,contrast,legible,boxes,stage,standing,clearPlace,captionSeat}.ts`, `web/src/review/rules/place.ts` | Finished. The rules were measured on few pictures |
| The copilot on seven jobs: 86 questions to Claude became 66, 329 calls of tools 138, 11 failed calls 1, and what was sent 42 % less. It changes many timelines in one go and goes on after a reload | `web/src/ai/agent` | Finished, with a pretend Claude. Tokens are estimated, and the search for tools is an imitation |
| Cut by hand: J and L cuts, a shot and its detached sound that stay in step, points on the volume line, pasting parts of a look, keys of other programs, double clicks on nests and titles | `web/src/editor/{actions,pairs,openClip}.ts`, `web/src/editor/timeline` | Finished. Not on a Mac |
| Free music and sounds from the web with licence and credit, and quiet music under every clip | `server/src/ai/stock.ts`, `web/src/sounds`, `web/src/studios/MusicChoice.tsx`, `core/src/bed.ts` | Finished. Openverse was only tried with a pretend server |
| Translated ads and clips say when their original has changed, and only what is new is translated and spoken again. The sentence that something was made with AI is in the language of the video | `core/src/{again,heardAgain}.ts`, `web/src/ai/dub.ts`, `web/src/review/openness.ts` | Finished. Nobody who speaks these languages has read the sentences |
| One project in two windows: what is done in one arrives in the other | `core/src/reunite.ts`, `web/src/state/project.ts` | Finished |

## The seventh round: what a shop and a phone bring along, and the Mac

Two more people who had never seen the app: a small shop that has photos of a candle and no key, and somebody with a folder of phone videos and a song. Then the
papers that jobs come with, and everything a Mac does differently.

| Part | Where | State |
| - | - | - |
| Ads for a small shop: angles, hooks, words and reviews that fit what it sells, prices, a last day for orders, photos to the edge, titles that keep clear of the thing | `web/src/studios/ads/craft`, `web/src/brandkit/shop.ts`, `core/src/reviews.ts` | Finished, on one made-up shop. The words on the screen that go on from the voice begin with a small letter, and the post texts of one test are all the same |
| "Cut to music": a folder of films becomes a video on the beat, with the best seconds of each, sorted by the time they were filmed | `web/src/editor/montage`, `web/src/ai/rhythm.ts`, `core/src/{montage,beatTimes}.ts` | Finished. What moves in a shot and which seconds are best was tuned on drawn films. Filming times of a real camera were not seen |
| Documents: briefs, scripts, brand guides and reviews as Word, PowerPoint, PDF and text. A finished script becomes ads with its own hooks | `web/src/lib/{docs,pdf,zip,xml}.ts`, `web/src/documents`, `web/src/studios/ads/{reading.ts,steps/ReadDialog.tsx}` | Finished, on papers made for the purpose. Photos are taken out of a PDF only when they lie in it as JPEG. Text that runs from right to left counts as not readable |
| Tables: Excel files wherever a table is taken, one ad per row that finds its own columns, the results of the ad account | `web/src/lib/{table,xlsx}.ts`, `web/src/editor/table` | Finished. No price list of a real shop was at hand |
| The sheet of the own ad account (Meta, TikTok, Google) filled in with the finished ads | `web/src/export/{pattern,filling}.ts`, `AccountPage.tsx` | Finished, on sheets made up from what the platforms write about them. Nothing was uploaded |
| Split screen: two to four shots at once, by hand and by the copilot | `core/src/splitScreen.ts`, `core/src/commands/{splitScreen,keepSplit}.ts`, `web/src/editor/{splitScreen.ts,inspector/SplitScreen.tsx,preview/tiles.ts}` | Finished |
| A route on a map or photo, falling snow and lights, 31 built-in sounds | `core/src/commands/route.ts`, `web/src/editor/panels/elements`, `server/src/ai/local` | Finished. The sounds are computed, and nobody has listened to them |
| Photos of cameras (CR3, NEF, ARW, DNG and others) | `server/src/raw.ts`, `core/src/cameraFiles.ts` | Finished, on files built for the purpose. The finished picture that lies in such a file is used, not its raw data. RAW video cannot be opened |
| "Compare now": every paid model against what its service publishes today, free of charge, before anybody pays | `server/src/ai/published`, `web/src/settings/{Published.tsx,findings.ts}` | Finished, against pretend services. HeyGen publishes nothing to compare with; of OpenAI and Google only the names of the models can be compared |
| The free voice: choose among the voices of the computer; it knows which language a line is in | `server/src/ai/local/{speakers,speech}.ts`, `core/src/language.ts`, `web/src/ai/fitting.ts` | Finished. The voices of a Mac were never heard: its list was typed from memory. Apple allows them for personal use only, so they stay a stand-in for a real one |
| The preview comes closer: pinch, wheel, keys, the View menu | `web/src/editor/preview/near.ts`, `web/src/lib/wheel.ts` | Finished. A real trackpad was not at hand |
| "How to use it": the guide inside of the app, opened at the part that fits, and all keys. The copilot looks up where something stands instead of guessing | `web/src/help`, `web/src/ai/agent/helping.ts` | Finished |
| The search understands whole sentences ("make it faster", "get rid of the noise"); messages keep away from the work | `web/src/search/rank.ts`, `web/src/ui/quiet.ts` | Finished |
| Who says what without a key: voices are told apart by how they sound, heard, named and used for captions, labels and the cut between cameras | `core/src/tellApart.ts`, `web/src/ai/apart.ts`, `web/src/editor/panels/transcript/TellApart.tsx`, `web/src/editor/cameras/Voices.tsx` | Finished, with computer voices. 711 of 713 words of a made-up podcast went to the right person |
| Undo is still there after a reload, for six days; every timeline opens where it was left; steps are small | `core/src/{patch,history}.ts`, `web/src/state/{steps,left}.ts` | Finished, in Chromium. An edit less than a second before the reload can cost the steps, not the edit |

**The Mac.** Two pairs of files differed only in capitals, and on a Mac the app did not even build. `apps/server/src/names.test.ts` now fails when that happens again.
What else is different there was gone through by reading and imitating: which browser opens, Control-click, letters typed with Option, keys that macOS keeps for
itself, folders that belong to iCloud or Photos, the right to read a folder or a drive, and the two builds of ffmpeg that npm brings (4.4 for Apple chips, one of 2018 for
Intel). All tests of the server pass with an ffmpeg as old as that. None of it was seen on a real Mac.

## The eighth round: an agency and a podcast

Two more people who had never seen the app: an editor in an agency, with a brief, a brand guide, films from creators, a price list and a client who writes notes; and
somebody who makes a podcast with three cameras and a recorder. Everything was made up for it: drawn people, computer voices, one brand and one show. They found about
90 things. What stopped them became these parts.

| Part | Where | State |
| - | - | - |
| Words of a transcript are corrected without surprises elsewhere; words that nobody wrote down; a passage as a video of its own; a sentence cut out of every video at once; clips out of the finished cut of an episode | `core/src/{transcripts,elsewhere,fromCut}.ts`, `core/src/commands/{passage,smart,studio}.ts`, `web/src/editor/panels/transcript` | Finished |
| One moment from several cameras: another one for a shot or from here on, several side by side and apart again, a jump hidden by another camera. The voice is heard a moment before the face is seen. Two parts become one again | `core/src/{together,besides,voiceFirst,splitScreen}.ts`, `core/src/commands/{cameras,atOnce,shareFrame,voiceFirst,join}.ts`, `web/src/editor/cameras` | Finished. No real cameras or faces |
| Versions in other shapes: what stands together stays together, what was put in its place by hand survives an update, one that is behind says so. Opening, story and closing card are compared apart | `core/src/{versions,putByHand,edges}.ts`, `core/src/commands/{versions,reshape}.ts`, `web/src/editor/versions` | Finished |
| One closing card for all videos, with music that plays on to its end | `core/src/{endCard,credits}.ts`, `core/src/commands/endCard.ts`, `web/src/editor/endCard` | Finished. Nobody has listened to the place where the music is cut |
| A podcast: the sound file with title, show, number, cover and chapters, its cover at the end of clips, a list of the pauses with those that are meant | `core/src/episode.ts`, `core/src/commands/signoffs.ts`, `server/src/{exporter,recipes}.ts`, `web/src/export/Episode.tsx`, `web/src/editor/panels/transcript/CleanUp.tsx` | Finished. One file was exported and measured; none was uploaded to a host |
| Texts for the post beside every video, show notes too | `web/src/posting` | Finished for the drafts that need no key. Claude has not written any yet |
| Ads without a voice: scripts that are read, the time it takes to read them, a ready product ad with blanks, tables that find their columns and arrange every copy for its own words | `core/src/{silent,ask,fill}.ts`, `web/src/studios/ads/craft`, `web/src/editor/{table,panels/elements}` | Finished, on made-up shops. What Claude is told for them was only tried without Claude |
| The brand: weight of headings, an own look for captions, letters that can be read on its own colours. Closing cards take the cut-out, the right version of the logo and a colour of the brand by themselves | `core/src/{legible,captionLook,stage}.ts`, `core/src/commands/{brandStyle,stage}.ts`, `web/src/brandkit` | Finished |
| Find and replace in the whole project; after a new price or name the app says where the old one still stands | `core/src/{written,accents}.ts`, `core/src/commands/replaceWords.ts`, `web/src/wording` | Finished |
| Levels that stay right: a voice that joins a finished mix, a file that takes the place of another. The server hears whether anybody speaks in a film, so that wind is not turned up like a voice | `server/src/voiced.ts`, `core/src/{sounds,balance}.ts`, `web/src/ai/{sound,levels}.ts` | Finished. Tuned with computer voices, computed sounds and some 35 noises. Nobody has listened to a balanced mix |
| The check goes by the platform a video is exported for | `web/src/review/check.ts`, `web/src/export` | Finished |

## Read once more

Two readers who had not written any of it went through everything from the eighth round and proved each fault they named: 24 in `core` and the server, 21 in the app. All
of them are mended, 39 with a test of their own. Then cutting itself was tried with random edits, tens of thousands at a time, and with a made-up episode in the page.

| Part | Where | State |
| - | - | - |
| Lines, last words and pauses cut out of a talk from several cameras leave no flash of whoever said them, and whoever is seen says what is heard. Another line brings the camera that shows who says it, also when a recorder took it down | `core/src/{inStep,lips,closed,waiting,remnants}.ts`, `core/src/commands/{voiceFirst,swapLine,onWords}.ts` | Finished, with drawn people. What is left stands under "Known gaps" |
| Something put between two shots, shots moved and copied, time cut out: no scraps of a frame or two, no voice torn apart, titles as long as they were | `core/src/commands/{room,moveIn,edit}.ts`, `core/src/remnants.ts` | Finished |
| The check finds a shot that only flashes up beside a cut. When it goes by an app that the video was not made for, the video keeps clear of that one's buttons from then on | `web/src/review`, `core/src/safe.ts` | Finished |
| Long timelines answer sooner: 6,300 clips on one hour, a cut in 78 ms, a shot deleted and closed up in 209 ms, both without drawing | `core/src/{timeline,closed,pairs,transcripts}.ts` | Finished |

## Next, in this order

What only a person with a Mac, own footage and own keys can find out stands in `docs/FIRST-REAL-USE.md`, as a list to tick off. In short:

1. **First run on the MacBook.** `npm install`, `npm start`, import a real folder, cut, export. Not in a folder that iCloud keeps in step (Documents and Desktop can be).
   Write down here what differs from Linux: the free voice uses the Mac's own `say`, ffmpeg can use the Mac's video chip, and the preview and export use its
   graphics card.
2. **Each service once, with its cheapest model**, starting with Claude, then ElevenLabs, then fal. Before the first one: Settings, Models, "Compare now" costs nothing
   and lists what a service has changed since; "Copy for Claude Code" hands that list over. Tick the services off in the table "What makes what" in
   `docs/SCOPE.md`. A wrong field shows up as a failed task with the service's own message; the requests are in `apps/server/src/ai/vendors`.
3. **A real recording of an hour** through the Clips studio (a test picture of an hour went well), and **a real product** through the Ads studio.
4. What is marked "Partly" or "Not yet" in `docs/FEATURES.md`; every "must" is built. Posting to platforms and ad accounts (phase 10 in `docs/SCOPE.md`) comes first, and
   needs developer accounts of the owner.

## Last full check, 24 December 2026

On Linux, without a graphics card and without real keys:
- All 6,649 tests outside of the browser, the types, and all 225 picture, sound and playback tests in the browser pass.
- 620 made-up editing sessions with chance edits, looked at after every edit: does anything overlap, do captions and lines sit where they belong, does undo give back
  exactly what was there. Two of them fail in rare ways that are known: a slid shot leaves two sounds over each other for 0.07 seconds, and in one ad a still is lost
  after its neighbours were deleted.
- About 141,000 chance edits in made-up talks from several cameras: picture and sound stay together to within about three frames, which is rounding between frame rates,
  apart from the cases under "Known gaps". 1,500 things put between shots and 900 pieces of time cut out left five scraps of a frame or two.
- An hour of talk on the timeline in the finished page (`npm start`): a trim takes a third to half a second, undo a quarter, a reload about one and a half. In `npm run dev` the
  same edits take many seconds, because React's development version compares every property of every clip.
- Models that run in the browser on a graphics card were tried on an imitated one: transcription, faces and people give the same answer as on the processor. When a
  card cannot do it or is lost on the way, the work starts again on the processor (`fastest` in `apps/web/src/local/run.ts`).

Earlier in December, on the same kind of computer:
- Clips: a talk of 4:51 became three clips, exported as 1080x1920 H.264 at -14 LUFS.
- Ads: six files became five ads of 33 seconds with the person kept in the picture. One was exported and checked.
- With pretend services: keys, reading a product page, five voices, five pictures with the price asked first, three ads, a copilot message.
- One hour, 1080p, 5.9 GB, 8,665 words: 24 moments in half a second, four clips, and a clip from minute 47 that is exact to the frame. With the whole hour
  on the timeline, 578 cuts and 3,849 captions, every action answers at once. What made it slow before: styles without a place and `inherit`, see
  `highlight.css` and `timeline.module.css`. The small copy took 13 minutes here; one can work while it is made.
- Free transcription: 88 of 88 words. transformers.js 4.3 gives words the time of the next one; `onTime` in `apps/web/src/local/speech.ts` corrects it.

## Known gaps

**Editing**
- A smooth cut bends the two pictures towards each other. Where somebody has moved a lot in between, one picture in the middle shows both; a busy picture from a
  moving hand is better off with a punch in.
- Undo takes a recorded voice off the timeline; the file stays in the library. A picture or voice that arrives on an empty ad card is outside undo.
- Changing a script does not change ads that were built from it. They say that they are out of date, and one button renews them.
- The free transcription listens to a whole file, also when the clip uses a part of it. Cutting out and finding people look at the part that is needed.
- Cutting out by click takes about 40 seconds here for every second of film, without a graphics card. What passes quickly in front of the thing leaves pieces for some
  pictures. A click in one of them puts that one right, not always those beside it.
- Captions belong to the clip that speaks them. Where two voices speak at once, or a cut goes through the middle of a word, a caption can come a little early or
  late. Beat markers stay where the music has them when the pace of a video changes.
- The camera picture of a stream is found by its straight edges. A round one, and one without a border in a game, needs the free face model, or two drags.
- The script panel reads the timeline, not single library files.
- A title that follows something stays where it is when its clip is made wider by hand.
- Where a moment begins and ends well is judged by English words. Other languages get the rules that need no words: pauses, laughs, camera changes.
- In a timeline with gaps, moving a shot that has a J cut keeps the lead of its sound over the empty stretch, as in Premiere.
- Playing backwards and faster than four times is silent.
- With an hour on the timeline and all of it in sight, a zoom step takes up to half a second.
- In a split screen the dividing line of "Compare with a still" and the part of a shot that is seen can shift a little when they are dragged there and back.
- A cut between cameras stays on whoever answers when somebody throws in less than two seconds.
- When words are cut out of a talk from several cameras, a view of everybody that is used only once, for one person's turn, counts as showing that person alone, and a few
  frames of other lips can be left there. The same goes for a shot that is trimmed by hand until it is shorter than the time by which its voice comes first.
- Find and replace does not find a phrase that goes over two spoken sentences. Names of timelines and rules kept with a client are not in its list.
- A closing card that is put into other videos replaces theirs, also where somebody had changed it by hand. The pictures in the window show it before.

**Browsers**
- Built and tried in Chromium. Chrome and Edge are what to use; Safari and Firefox were never tried.

**Following, masks and surfaces**
- What is laid on a screen was measured on made-up films only, one of them with a drawn phone in front of real people. Corners marked more than about 3 % of
  the thing's size off can land on the rim of a phone instead of its glass. A picture on a soft screen whose content scrolls can lose a corner by ten pixels.
  What is laid there also covers fingers in front of it.
- An outline cannot be drawn on something that lies on a surface. The box for correcting one place is not shown there either.
- A correction and a blur end where the thing is lost, with a marker. Masks and pinned clips do not say so when their clip is made longer later.

**Repairs, languages, notes**
- Less noise, no flicker and smooth slow motion are worked out on this computer, one after the other, at a few pictures a second. Bands of a lamp that
  crawl more slowly than about once a second stay.
- Smoother skin is found by its colour, so a warm wall or brown hair can be smoothed a little. It reshapes nothing.
- Straighten lens moves the picture after everything was placed: a title pinned to something in it is placed as if the lines were still bent.
- A person in front of a title also covers stickers that lie under the title. Studio voice takes out steady noise only and treats two speakers alike.
- Caption clips on the timeline still show a bleeped word; in the picture and in every file it is covered.
- A voice can be copied with ElevenLabs only. New shots last two or three seconds at least, so a shorter bad stretch plays them faster.
- Taking the old voices away for another language also takes music away that was recorded with them. Timelines inside of others stay as they are.
- Takes are found by their words, one line at a time, and need a transcript.
- Cutting to the music leaves cuts inside of speech where they are.
- Notes on an older export do not follow later cuts. Mail programs on phones run no scripts: the page can be watched there, not written on.
- The project file holds the list of steps, with what the copilot was asked.

**Media**
- Of a Photoshop file, effects, adjustment layers and smart filters are named, not drawn.
- Files on Google Drive above about 100 MB have to be downloaded in the browser first.
- 5.1 sound is mixed to stereo with a quieter centre.
- Noise and room that a sound group takes out are facts of a recording, so a group skips timelines that lie in it.
- Whether somebody speaks is heard by syllables whose pitch moves. Whispering has none, so a whispered film counts as one without a voice until its words are known or
  somebody says what it is; "Balance everything" then says that it was not turned up. A voice no louder than the noise around it can be missed too. Files that came in
  before 24 December 2026 are listened to the first time their timeline is balanced.
- `.cube` files that hold both a curve and a cube are refused.

**Export**
- With an ffmpeg that has no libx264, an interrupted H.264 export starts from the beginning.
- Sections that were drawn ahead are drawn again after the app was updated.
- An EDL holds one track of pictures and two of sound. XML, FCPXML and OpenTimelineIO hold more, but no outlines of titles and no ducked music. The export window
  lists what is lost before the file is written.
- When a timeline comes back from another program while the own one is open, its changes are listed there, not taken over.
- Finished videos are copied out of their folder one by one or together with it; there is no button that downloads all of them. The table of files is a CSV file, no .xlsx.
- A logo as SVG that comes by path or web address is refused where ffmpeg cannot read drawings. Dropped into the page it works everywhere, because the browser draws it.

**AI and money**
- Hedra and HeyGen have models without a published price. The app always asks before using them.
- Two HeyGen prices are worked out from other prices, see `docs/research/vendor-apis.md`.
- Deleting a clip that is still being made does not stop the work or its cost. Cancel it in the task list.
- If the server stops while a service is answering, the task ends as "unknown" and the money is not in the list of costs.
- Requests to the services ignore a proxy set in the environment.
- The copilot has no tool that draws a map.
- Keys of other programs come from published lists. Two could not be confirmed, see the notes in `web/src/keys/sets.ts`.
- A recording of more than six minutes cannot be taken apart in one go. Of parts that came back too short nothing goes on the timeline; they are in the library.
- Without a key voices are told apart by how they sound (`core/src/tellApart.ts`). It was tuned with four computer voices, made harder with noise, rooms and music, and
  never heard real people. Voices that are much alike get mixed up, and it says so. A word or two thrown in can stay with whoever spoke before.
- Without a key, the parts of an ad that is copied are told by English words only.
- The question whether somebody agreed is asked for pictures: photos used for presenters, and those filed as a person when something new is made from them. New
  words for filmed people (lip sync, another language) are not asked about.
- What has to go from a video, and whom a mask model should follow, is clicked in the first picture of the clip.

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

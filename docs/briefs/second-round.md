# Second round: the gaps that matter

Phase 9 of `docs/SCOPE.md`, split between specialists. Read `common.md` and `ui.md` in this folder first, then the shared rules below, then your part.
`docs/STATUS.md` says what works today, `docs/FEATURES.md` lists every feature with its state, `docs/research/editing-software-features.md` says how
other editors do it.

## Shared rules, where they differ from common.md

- **packages/core is not read-only this time.** Put new edits in a new file `packages/core/src/commands/<your part>.ts` and register it in
  `commands/index.ts`. New fields in `types.ts` are optional, so that a project saved yesterday still opens.
- **Shared files** (`types.ts`, `commands/index.ts`, `core/src/index.ts`, `api.ts`, `server/src/routes.ts`, `editor/panels/*Panel.tsx`,
  `editor/timeline/menus.ts`, `editor/shortcuts.ts`, `lib/shortcuts.ts`, `ai/agent/toolbox.ts`, `tools/standin/server.ts`): make the smallest addition that
  works, with the Edit tool, directly after reading the lines. Never reformat, reorder or rewrite somebody else's lines, and never run a script over them.
- **A person and the AI get the same thing.** A new function is an edit with a schema and a description that tells the AI when to use it. Work that needs
  pixels or sound in the browser is a function in `ai/actions.ts` style, with a button for people and a tool for the copilot in `ai/agent/`. Do not add
  to `ALWAYS` in `toolbox.ts`: those definitions are paid for in every conversation.
- **What is made stays editable.** The result is ordinary clips, texts, points in time. No hidden mode, no baked file when there is another way.
- **Nothing from outside.** No packages, no downloads of software or models, no accounts, no paid calls, nothing published, no git commands that change
  anything. The coordinator commits.
- Eight people share four processor cores. Your ports for `npm run standin -- <server> <web>` are in your part. Names of your pictures begin with your
  letter. Stop everything you started before you report.
- Done means: seen working in the real page, by hand and through the edit; undo tried; one test for every rule that can be wrong; `npx tsc -p <package>
  --noEmit` clean for your files; and an exported file or a still that shows it, when it is about the picture or the sound.
- Better four things that work than seven that nearly do. Leave out what you cannot finish, and say so.

**Report** in at most 300 words: what now works and how to reach it, what you saw with your own eyes, what is weak or missing, which shared files you
touched, and for each row of `docs/FEATURES.md` you changed: its new state and texts for "By hand" and "With AI". Do not edit the docs yourself.

## A. Ready-made graphics (ports 4410, 5210)

Ads and clips live on graphics nobody wants to draw: a comment to reply to, a review with stars, a chat, a countdown. Today people build them from single
shapes.

- A clip kind `card` with `card: { template, fields, width }`. Templates are data in core (`cards/`): id, name, when to use it, fields with type, limits and
  a default (text, number, switch, colour, choice, picture from the library), and a natural length. The Inspector and the AI both read that table.
- Templates to make, in this order: comment bubble ("Reply to …"), review with stars and name, chat that appears line by line, phone notification, search bar that
  types, countdown (to zero, or to a date in words), price with the old one struck through, checklist that ticks itself, poll or two choices, step
  counter, sound wave.
- Neutral designs. No logos, no copies of a real app's interface, and nothing filled in that looks like a real person's review: the default texts say
  what belongs there. A review or comment field takes a source; `review/` warns when a testimonial has none (see how it treats claims).
- Drawing in `packages/engine/src/raster/cards/`, with the brand's fonts and colours as defaults, sharp at every size, same picture in preview and export.
  Texts wrap and shrink sensibly. Time inside a template is a function of the clip's frame, so scrubbing is exact.
- Sound wave: shows what is really heard at that moment, also after the voice was trimmed or moved.
- Before and after: an edit that takes two pictures or clips and makes the moving divider from masks and a line.
- Elements panel: cards with a live picture, drag to the timeline or click. Inspector: the fields. Edits `add_card`, `set_card`, `before_after`.
- Clips studio: a recording that is only sound becomes a clip with a background (brand colour or a chosen picture), sound wave, headline and captions.

## B. Recording, prompter, and being told (ports 4420, 5220)

- A recording window: camera, screen, or both at once, with microphone (and the sound of a shared tab when the browser offers it). Choose devices, see the
  picture and the level, countdown, pause, stop, watch it, keep or do it again. Camera and screen are two files that start together and land linked on two
  tracks. Long recordings must not live in memory only: write as you go, and nothing is lost when an upload fails.
- A prompter over the camera picture, near the lens: text size, speed, mirror, scroll by speed or by line; space pauses. In the Ads studio it reads the
  script: "Film it" on a card of the storyboard, or the whole script beat by beat with takes per hook. A kept take goes onto its card.
- Buttons: Media panel, Clips studio source, Ads studio storyboard. Permission refused, no camera, camera busy, tab closed: each says what to do.
- Browsers record WebM or MP4 with odd frame rates and no duration: check what the server makes of it, that sound and picture stay together over ten
  minutes (work it out from timestamps if you cannot wait), and that Safari's formats are chosen when Chrome's are missing.
- Told when it is done: long tasks (export, generation, transcript) show a system notification when the page is not in front, after asking once, at the
  moment it first makes sense. A switch in Settings.
- Chromium can fake devices: `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream --auto-select-desktop-capture-source=…`. Let
  `tools/standin/look.ts` take extra flags from an environment variable.

## C. Your own shelf: styles, templates, brands, versions (ports 4430, 5230)

Everything a person has set up once should be there in the next project.

- A shelf on this computer, outside the projects (`data/shelf/`): caption styles, title styles, looks (a grade), effect stacks, whole pieces (a group of clips
  with their texts and media), brand kits, project templates. Name, rename, delete, a small picture. Server routes in their own file, types in `api.ts`, and
  the same routes in the stand-in.
- "Save this …" where the thing is made, and "Yours" on top of the list where the ready-made ones are: captions, text, looks, effects, elements.
  Media in a saved piece is copied along and imported into the project that uses it.
- Brand kits: save, load into a project, one can be the standard for new projects. Logo and fonts come along.
- Project templates: save a project as a template with or without its media; Home offers them when starting something new.
- Named versions: "Save a version" with a name and a note; the list of earlier versions shows names, lets you look at one without leaving the current state,
  bring it back, or open it as a copy. Named ones are never thrown away by the clean-up.
- The copilot can list the shelf, use something by name, and save something when asked.

## D. Keys, command search and the timeline tools professionals miss (ports 4440, 5240)

- Command search (mod+k): everything the app can do, found by a few letters and by words people use for it: menu entries, tools, panels, effects,
  transitions, looks, titles, timelines, files, settings, "jump to 0:12". Shows the key next to it. Recent ones first. Things that cannot be done right now say why.
- Changeable keys: a page in Settings with search, press-to-set, clashes shown and solved, back to standard; ready-made sets for Premiere Pro, DaVinci
  Resolve, Final Cut Pro and CapCut (from their official lists; write the address and date beside the table). Tooltips, menus and the "?" window show the
  keys that are really set. The studios' keys belong in that window too.
- Timeline: rate stretch tool; extend the nearest edge to the playhead; match frame (to the source viewer at that exact frame, and back); fit to fill (four-point
  edit) as a drop mode and in the source viewer; named subclips from the source viewer; choose which tracks receive an edit; a switch that keeps the main
  track closed up; select everything from here on; a searchable list of every clip that jumps to it.
- Every timeline tool is an edit the copilot can use, or an existing one.

## E. Words: speakers, captions, first cut (ports 4450, 5250)

- Speakers: rename everywhere at once, merge two, say who speaks in a stretch, a colour for each. Captions can take the speaker's colour, and name labels can
  be made from the names.
- Bleep: chosen words, or a list of swear words to look for, are muted or bleeped in the sound and masked in captions ("sh*t" or "****"). One switch turns it off
  again. Ad platforms want this.
- Emoji in captions: suggestions per caption from a table that ships with the app, never more than one in a few lines, drawn by the system's own
  font; the AI can choose them too. What the preview shows is what is exported.
- Cut on paper: mark lines in the script (also from several recordings), put them in order, and get a timeline from them.
- First cut: chosen footage becomes a draft without a key: talking parts in order without pauses, repeats and false starts (keep the last good take
  and say what was dropped), other footage over the longer stretches. With Claude: the same, but it reads what is said and chooses.
- Correcting single caption times and splitting or joining captions by hand in the list, when that is missing.

## F. Seeing: follow, steady, match (ports 4460, 5260)

Works on frames in the browser, in a worker, like `local/faces.worker.ts` (its `film()` reads frames of chosen stretches).

- Follow a thing: draw a box in the preview, and get its path through the clip (position, size, turn), forwards and backwards, with a stop when it is lost.
  Use the path for a mask, a blur or pixelation, a text, a sticker, a picture. The path becomes points in time that can be changed.
- Hide faces: every face, or chosen ones, blurred or pixelated, following them. Uses the face finder that is there.
- Steady a shaky shot: measure the shake, smooth the path, zoom in as far as needed and say how far. A strength. Undo and off.
- Colour by numbers, no key: "Balance" (white, black, exposure from the picture), "Match to this shot" (from one clip to another or to a still), and scopes
  next to the preview: waveform, RGB parade, vectorscope with the skin line, histogram. Results are ordinary colour settings.
- The copilot can use all of it, and gets the numbers of a frame when it asks how a shot looks.
- Test with small made-up films whose movement is known: say how many pixels it is off.

## G. Ads: versions that stay together, tables, results (ports 4470, 5270)

- **One body, many openings.** Someone fixes the body of one ad and wants it in the other eleven. Edit `update_versions { from, to, part }`. `body`: everything after
  the opening of `from` replaces everything after the opening in each of `to`, and each keeps its own opening. The opening is the stretch covered from the start
  by clips of the main track with `beat: 'hook'`; without one, refuse and say why. `all`: a version in another shape is made again from `from`, by the code
  behind `duplicate_sequence`, inside the timeline that is there: its id, name, variant and post texts stay. Say what was replaced. One undo.
  Buttons in the last step of the Ads studio, in the list of timelines and in the Inspector of a timeline, with the number of ads. The copilot can use it.
- **Post texts and results**: finish what lies in `docs/drafts/ads` (see its README), then delete that folder. Results: drop the table from Meta, TikTok or Google
  on the page, match rows to ads by name, say what won and how sure that is, and offer the next test. Never call a small difference a winner.
- **Fill from a table**: a timeline with `{name}`, `{price}` in its texts, or with marked pictures, and a table (CSV, or pasted from a spreadsheet) give one
  timeline per row. Match columns by hand when names differ, see the first rows filled in before anything is made, pictures by file name from the library or by
  address, missing values said plainly. Edit `fill_table`, at most 60 at once.
- Export names for ads stay readable and different from each other.

## H. Sound and several cameras (ports 4480, 5280)

- Line up by sound: a separate microphone or a second camera is moved to where it belongs, by comparing the sound of both files. Say how sure it is, and
  leave everything alone when it is not. Afterwards the clips are linked, and the camera's own sound can be switched off.
- Several cameras: recordings of the same talk, lined up, become one cut that shows whoever is speaking: by speaker in the transcript, by who is loudest on their
  own microphone, or by moving mouths. No cuts shorter than a second or two, a wide view now and then, never mid-word when it can be avoided. The result is
  ordinary clips; "show camera 2 here" changes one stretch by hand.
- Balance everything: one button for a mix that is right: voices at the same loudness, music under speech, effects not louder than voices, −14 LUFS. Says what it
  changed. It uses measured loudness, not guesses.
- Voice repair without a key: softer S sounds, rumble, hum, less room (say honestly how far it goes), with an amount each. Same sound in preview and export.
- Export separate files for voice, music and effects that start together and add up to the mix.
- A sound with the transition: whoosh, click or hit from the built-in sounds, timed so its loudest moment sits on the cut.

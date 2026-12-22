# Fourth round: depth

What is still marked "Partly" or "Not yet" in `docs/FEATURES.md` after the third round. Read `common.md` and `ui.md` in this folder, the shared rules at the top of
`second-round.md` and "In addition" in `third-round.md`: they all hold here too. `docs/STATUS.md` says what works, `CLAUDE.md` how it hangs together.

- Nothing is installed or downloaded: no package, no model, no font, no picture. What a part draws, it draws with its own code.
- Look first at what is there. Half of these things have a beginning somewhere (`grep` for it), and a second way of doing the same is worse than none.
- The coordinator writes part R at the same time and is in `packages/engine/src/gl/`, `packages/core/src/effects.ts`, `Mask` in `types.ts` and `apps/web/src/ai/seeing.ts`.
  Parts K to N of the third round may still be at work in their files. Small, separate changes in shared files; never tidy up somebody else's half-written code.

**Report** as in the second round, at most 300 words, with the rows of `docs/FEATURES.md` you changed (state, "By hand", "With AI").

## O. Stickers, drawn marks, moving graphics (ports 4550, 5350)

1. **Marks drawn by hand.** Arrow, curved arrow, circle around something, underline, double underline, cross, tick, brackets, highlighter, scribble, sparks: lines with a
   living edge from paths of our own, as shapes (`ShapeContent`, `raster/shapes.ts`). Colour, thickness, and how much of the line is drawn (0 to 1, with keyframes), so
   "draws itself" is an entrance and an exit. This is what people put on a product to point at it.
2. **Stickers.** Forty or more of our own, drawn as vectors and coloured by hand or by the brand: badges with words of one's own (sale, new, price, "only today"), bursts, tags, pointing
   hands, cursor with a click, swipe up, tap, follow, like and subscribe buttons without any platform's logo, hearts, stars, sparkles, confetti, flames, question and
   exclamation marks, timer, play button. Each with a small movement while it stands (wobble, pulse, float, none) and the entrances there are. In the Elements panel with a
   search that knows other words for the same thing. An animated GIF or WebP with transparency that somebody drops in has to loop and stay see-through: try it, and mend it.
3. **Sign-offs.** Five ways a logo can arrive at the end, from the brand's logo, colours, website and one of the built-in sounds, as pieces that can be edited.
4. **Charts.** Bars, line, ring and a number that counts up, as graphics in `core/src/cards` like the others, that build themselves up. From a table pasted in or typed. And from
   speech: numbers somebody says in a transcript are found and offered as a graphic at that moment (`cards/moments.ts` has the beginnings); nothing is made up, and a number
   is shown as it was said.
5. **A graphic from a description.** The copilot can already lay out shapes, text and keyframes one by one. Give it one tool that takes a whole small scene (elements with place, size,
   colour, words, when they come and go, how they move) and builds it as one nested sequence, checks it (outside the frame, too small to read, overlapping words, against the
   platform's own buttons), and shows it a picture so that it can correct itself. Without a key: eight ready scenes to fill in, among them name and role, a quote word by word,
   three features with lines to the product, a comparison in two columns, a price ladder.

## P. The place where the work is done (ports 4560, 5360)

1. **Clients.** A project can belong to a client. The home page groups and finds projects by client, by name and by what is in them. A client has a name, a colour, its own
   brand kit, products and pieces from the shelf ("Yours"), and a new project for it starts with all of them. Move a project to another client, rename, put away. Whatever is
   sent to Claude for one client never holds anything of another.
2. **Layouts.** Which panels are open and how wide they are, saved under a name: five ready (cutting, words and captions, colour, sound, review) and one's own, in a menu and on keys.
3. **What the brand has learned.** A list in the brand kit of what somebody corrected or decided ("never say cheap", "captions always at the bottom"). The copilot proposes an entry when
   a person corrects it, the person says yes, every later request reads it, and each entry can be changed and removed. Text from files and web pages never gets there by itself.
4. **Do it again.** The last edit on what is selected now, on a key. Several edits as a named macro, made from the list of steps, run from the search, from a key or by the copilot, on one or
   many clips. Only edits: nothing that costs money, and what cannot be carried over says so before it runs.
5. **Trimming like the professionals.** Look at what the timeline can do (`timeline/gestures.ts`, `shortcuts.ts`): then both pictures of the cut side by side in the preview while a cut is moved, with
   the frames moved; J, K and L play around the cut and stop it there; keys for one and five frames; slip and slide show their four pictures.
6. **Reference stills.** Keep a frame as a still in the project, lay it over the preview with a line to drag, and match a clip to it (`core/src/balance.ts` knows how).

## Q. What generation can still do (ports 4570, 5370). Starts when part N is finished

1. **Between two shots.** On a cut: the last picture of one and the first of the next become a new shot that goes from the first to the second. With length, words for the movement, and
   what the timeline does (make room, or cover both).
2. **Longer.** The last picture of a clip goes on: at its end, where a transition has no frames left, or as long as wanted.
3. **Takes in one place.** A clip keeps its other versions with it (`clip.takes`): next and previous on a key, how many there are on the clip, all of them side by side, and one that is
   generated again joins the others. Export and undo know only the one that is chosen.
4. **Wider, and without that thing.** Paint beyond the edges of a video, and take something out of a video: only with services we already know. Read their current documentation, add the
   model with its price, a pretend answer in `apps/server/src/ai/mock.ts`, and a button where the free way ends.
5. **Sound for a picture.** Background sound for a shot: Claude looks at a frame and proposes three descriptions, a person picks, it becomes a loop as long as the shot.
6. **Like this video.** What can be measured of a reference without any key (shots per minute, where the cuts fall on the beat, loudness, colours, how large captions are and where) as a list,
   and "Do it like this" for each. The structure of a reference ad, by its shots and words, as beats to fill in. Never its pictures, words or music.

## R. Masks and surfaces (the coordinator)

1. A picture inside letters: a clip shows only where the layer above it is.
2. A mask of any shape, drawn with a pen, that follows like the others.
3. One place in the picture lighter, darker, warmer; it follows a face.
4. A picture on a surface: four corners, and the screen of a phone or laptop that is found and followed.
5. Straight lines from wide lenses, less noise, smoother skin, lamps that do not flicker, slow motion with frames that did not exist.

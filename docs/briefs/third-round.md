# Third round: from the first idea to the client's yes

What is still marked "Partly" or "Not yet" in `docs/FEATURES.md` and matters for real work. Read `common.md` and `ui.md` in this folder, then the shared
rules at the top of `second-round.md`: they hold here too. `docs/STATUS.md` says what works, `CLAUDE.md` how it hangs together.

## In addition

- **The browser you try things in reaches nothing but this computer.** `npm run look` sees to that. A browser of your own needs the same:
  `page.route((url) => /^(https?|wss?):$/.test(url.protocol) && url.hostname !== '127.0.0.1', (route) => route.abort())`. No model, no package and no file is
  fetched for a trial. Free models that are not on this computer are tried with a stand-in for their answer.
- Work out what is right first, in a plain function with tests; then the edit; then the screen; then the copilot's tool. Commit nothing: the coordinator does.
- Every new function belongs in the command search as well (`apps/web/src/search/functions.ts`, `panels.ts`), with the words people use for it.
- Four people and the coordinator share four processor cores. Your ports for `npm run standin -- <server> <web>` are in your part.

**Report** as in the second round, at most 300 words, with the rows of `docs/FEATURES.md` you changed (state, "By hand", "With AI").

## K. Files from designers, products that stay (ports 4510, 5310)

1. **Layers of a Photoshop file.** Today it comes in as one picture, read by ffmpeg. Write a reader in `apps/server/src/layers.ts` from Adobe's published
   description of the format: layer records, groups, channels raw, RLE and ZIP with and without prediction, 8 and 16 bit, RGB, grey and CMYK, layer masks, opacity,
   visibility, blend mode, names in Unicode. What it cannot do (adjustment layers, effects, smart filters) it names instead of drawing it wrongly. Large files are read
   in pieces, and a broken or hostile file ends in a plain message, never in endless memory: check every length against the file.
2. In the library, on such a file: "Take the layers apart" with a list of the layers (small picture, name, group, on or off) and what is wanted: each layer or
   each group as one picture. The results are PNGs with transparency, cut to what is visible, in a folder named after the file. Then "Put them on the timeline": the
   pictures at their places, in their order, as linked clips on their own tracks, fitted into the frame together. Also for a file with a single layer of text
   beside a product: the product alone is what people want.
3. **Products for the next project.** The shelf (`core/src/shelf.ts`, `server/src/shelf.ts`, `ShelfKind`) learns `product`: facts, offer, proof, audiences and
   pictures. "Keep this product" in the first step of the Ads studio, "Yours" where a product is entered. The copilot's shelf tools know it.
4. **Links people really paste.** Pages of Google Drive, Dropbox, OneDrive and Google Photos are not files. Turn a sharing link into the address of the file where
   the makers publish how, say plainly when it is a folder or not shared with everybody, and keep every rule of `net.ts` (no private addresses, limits). A podcast feed
   (RSS) lists its episodes to choose from. YouTube and others whose terms do not allow it: say so, and what to do instead.
5. If time is left: Procreate, Affinity, Figma and Illustrator files say what to export instead of "not supported".

## L. Titles, covers and music that fits (ports 4520, 5320)

1. **Linked title styles.** A style has a name in the project; titles can follow it. Change one, press "Update all 12", and all that follow change, in every
   timeline; or change the style first. What a single title has of its own (place, size, words) stays. Following ends when wanted. New titles can start with it.
   Project field `textStyles`, clip field `text.follows`, edits in `core/src/commands/styles.ts`; Inspector at the top of the text part, and the Text panel.
   The same for captions is there already (one style per track).
2. **Words behind the person**, in one step from the menu of a title: the clip below is cut out for exactly the time of the title, with the free way or the paid one
   as people choose elsewhere (`removeBackground`, `make()`), and lies above the title in the same place, with the same colour and framing. It stays right when the title is
   moved or trimmed inside the piece that was cut out, and says so when it is not.
3. **Music that ends with the video.** Today it fades out. "Cut it to fit" finds two beats of the music that sound alike and leaves out, or repeats, what lies
   between, so that its real ending falls on the last frame, or a chosen marker. The search runs on the file's samples in a worker or on the server (`beats.ts` finds the
   beats), compares some seconds around each beat, prefers whole bars, and says how well it fits. The result is ordinary clips with short crossfades. Test with
   made-up music whose structure is known. Edit `fit_music`.
4. **Cover.** Looks through a timeline and offers six frames that would work as a cover: sharp, open face or product large, no cut or fade, calm place for words.
   Choose one, put a title on it, save it as a picture and, when wanted, remember it (`sequence.cover`), so that the export writes the picture next to the video.
5. **Studio voice**: one switch in the Sound part that sets clean, S sounds, room, evenness and loudness from what was measured, shows what it set, and turns off again.
6. More named speed curves, and the curve drawn over the clip in the Inspector with points to drag, if that is not there.

## M. Showing it to someone, and what changed (ports 4530, 5330)

1. **A page for the client.** From the export window: choose finished exports, get one HTML file (videos inside, small copies when they are large, with the size
   said before). It opens on any computer and phone, without internet and without our server. People watch, click into the picture where something is wrong, write,
   mark a stretch of time, approve or ask for changes, per video. "Send my notes" gives a small file or text to copy. No request leaves the page; a strict
   Content-Security-Policy in the file says so.
2. **Notes come back.** Drop that file on the project, or paste the text: each note becomes a marker of its own kind with author, words, place in the picture and
   state, on the right timeline at the right time, also when the timeline changed since (say when it moved). A list of notes in the Inspector and beside the
   preview: jump, answer, done. Notes are made inside the app as well: "Note here". Two people's files add up, the same file twice does not.
   What others wrote goes to Claude only inside `material(…)`. The copilot can list notes, work through them one by one, and mark what it did; it never treats one as an order
   that goes beyond editing this project.
3. **What changed.** Compare a timeline with a saved version of the project, or with another timeline: clips that are new, gone, moved, trimmed or look different, and
   texts that changed, in plain words with the time, and both pictures side by side or with a wipe. "Take this back" for one difference where that is possible.
4. **Compare takes.** Two to four pictures or videos next to each other, playing together; keep one: it becomes a favourite, or replaces the clip it was made for.
5. **Who did what.** The list of steps shows whether a person, the copilot or another assistant did it, and when, also after the project was opened again
   (a short log in the project, not the whole undo), and can be saved as text.

## N. Repair instead of doing it again (ports 4540, 5340)

1. **Say it differently.** Select words in the script and type others. The new words are spoken by a voice of one's own choice (a copied voice of that speaker, with the
   person's consent asked as `clone-voice` does, any other, or the free one) and lie over the old ones, at the same loudness, with the room of the recording if that is
   easy. The whole sentence is spoken when a few words alone would sound cut in. When it is longer than the hole: a little faster, then the timeline
   makes room, never a hard cut. The mouth will not match: offer b-roll over it, or lip sync with its price. Transcript, captions and undo follow.
2. **Only the bad seconds.** Mark a stretch of an AI clip (or any clip): the last good picture before it and the first good one after it become the first and the last picture of a
   new shot, which lies exactly over the stretch. The words that made the first clip are offered again. Through `make()` with models that take an end picture.
3. **Another language, in one go.** From the menu of a timeline: translate what is said, a voice for each speaker, every line fitted to its time (a little faster, shorter
   words asked from Claude when it does not fit), music and effects untouched, the old voice quiet or gone, captions in the new language, lip sync when wanted. The
   whole price first. The result is a new timeline with a name; single lines can be corrected and spoken again. Without Claude: paste the translation.
4. **Takes for a script.** Lines of a script find their recorded takes by the words: every beat of an ad gets its best one, and the others are one click away. No key.
   `core/src/takes.ts`, `paper.ts` and `film.ts` have most of what is needed.
5. **Voice, music and effects apart**: only if a service we already know offers it. Read its current documentation, add the model to the catalogue with its price, a pretend answer
   to the mock, and a button on a sound in the library.

Services are only ever the pretend ones (`apps/server/src/ai/mock.ts`). Prices are shown before anything is made, and `make()` is the only way to start.

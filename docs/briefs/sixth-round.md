# Sixth round: what two people found who used it for a real job

One of them made ads for a bottle from two photos and two films, the other cut a podcast episode into clips. Both had never seen the app. What stopped them, or came out wrong, is
listed here by where it is mended.

Read `common.md` and `ui.md` in this folder, the shared rules at the top of `second-round.md`, "In addition" in `third-round.md` and the first lines of `fourth-round.md` and
`fifth-round.md`: they all hold here too. `docs/STATUS.md` says what works, `CLAUDE.md` how it hangs together.

- Nothing is installed or downloaded: no package, no model, no font, no picture. No calls to Claude or to vendors. The browser reaches this computer and nothing else.
- Shared files are changed with small, separate edits made directly after reading the lines. Never with a script over several files. Others are at work in the same folder: read a line
  again right before you change it, and leave what is not yours.
- New fields of the project are optional, so that every saved project still opens. Whatever a button does, the copilot can do with the same edit.
- A message that a person sees names a button, for the AI it names the tool (`ctx.actor === 'ai' ? … : …`).
- Before you mend something, make it happen once in the page. Afterwards look at it again, at 1440x900 and 1280x720.

**Report** as in the second round, at most 300 words, with the rows of `docs/FEATURES.md` that change (state, "By hand", "With AI"). Write a point into the report as soon as it is finished,
not at the end.

## V. Who is who, and what belongs to a moment (ports 4600, 5400)

1. **A laugh is not a pause.** Every gap between two words counts as a pause today (`pauseRanges` in `core/src/transcripts.ts`, used by `tighten_speech`, by the recipe for clips and by the
   check), whatever is heard in it. A loud gap is a reaction and stays, together with a breath around it. The finder of moments measures the same thing already (`studios/clips/moments.ts`).
   One measurement in the core, used by all of them. The edit has an option to cut reactions as well.
2. **A moment ends after the laugh** and not before it, takes in the pay-off when that follows at once, and does not begin with "I want to go back to something you said earlier" or with a
   long question when the answer stands alone. Titles do not break off in the middle. What is said about the opening is about the opening it has now, also after its start was moved.
3. **A cut close to a camera change** moves onto it. A single frame of the other person is left over today when the pause remover cuts some frames beside one.
4. **Say once who is who.** After the words are there: name the speakers where they are seen (step Source, the words of a moment), and tell for each of them which face it is, with one click
   on a face. It is kept with the recording. "Follow", "Both", close-ups, name labels and the colours of captions use it: the transcript knows who speaks, so the mouths only decide where
   it does not. The app proposes it by itself from shots in which one person is alone while one speaker talks, and from mouths that move. A wrong guess can be put right in the Clips
   studio, for all clips at once.
5. **"Split" and "Both" in a shot with one person** fill the picture with that person instead of showing a wall.
6. **No dead end without a key.** "Use a transcript you have (.srt, .vtt)" beside "Get the words", and the file window lets such files through. The message that the free model could not be
   fetched stays until something else is done. A moment can be marked by hand on the strip without any words. Listening models that need a key say what they cost and what they are good
   for (telling two voices apart), and lead to the place for the key, as the other lists do.

## W. One look for the clips, and files that can be used (ports 4610, 5410)

1. **The brand in the clips.** The step Style shows the colours, fonts, size and height of the captions and takes them from the brand kit. The headline has several looks, a place and a length
   ("stays to the end"). New clips have all of it, a finished clip can hand its look to the others, and own styles can be chosen wherever a style is chosen.
2. **A saved style keeps its place**, as the window for saving promises.
3. **"Make again" asks first** when somebody worked on the timeline by hand, and says what would be lost. A changed word or another caption style comes into a finished clip without making it
   anew. One wrong word can be corrected in the step Clips.
4. **A subtitle file people can read:** whole lines of up to 42 letters, two at most, one to six seconds each, also when there are no captions in the picture. Several files can be fetched at once.
5. **Chapters** go into the exported file and can be copied as a list for under the video. Setting a marker is seen at once, a second press opens its name, and a chapter is one click away.
6. **Even voices.** "Balance everything" evens out passages of one person as well, "Studio voice" does not undo that without a word, and a button that has nothing to do says so.
7. **"Cut on paper"** keeps the shape of the recording unless another one is chosen, and "Suggest a first cut" keeps to the length beside it.
8. **The checks** know a cut from a conversation from an ad: other lengths, and a lower third is not "too low" there.

## X. The ads page (ports 4620, 5420)

1. **Work by hand is safe.** The ad that was just edited is the selected one. "Update the others" shows which ad is the pattern and which ones change, and does not tick those that were edited
   by hand. Ads that are out of date say so, and building renews them instead of adding copies. Marked ads can be deleted together. Ticked shapes stay ticked.
2. **The bar under the preview** goes where it is clicked and plays on from there.
3. **What was paid for is seen.** New hooks appear whatever the filter says. A chosen model stays chosen. What failed is not offered as footage and does not show a price.
4. **Voices.** After a better voice was chosen the page says that these are still the old ones and offers all of them again, with the price. Without a key the free voice is offered by name.
   Whoever is made up for the ad speaks with a voice that can belong to them, and it is said before it costs something.
5. **A price before everything Claude writes**, as pictures and voices have it, and one honest sentence for the limit in Settings: it is either a question, or it does not claim to be one.
6. **What I have.** A folder dropped at the start is sorted: logo, product, films, music. Hooks can be filtered by what can be made from these files. The storyboard uses a cut-out that was made
   for it, prefers a fitting picture to a card with words, and does not offer first what was thrown out. Names of files differ.
7. **The free cut-out on a plain ground** leaves no halo and no blob around the shadow, and does not become the main picture without being asked. The one by clicking shows what is chosen and
   that it works.
8. **Advice that is right:** the brand kit for a dark brand, a logo that cannot be seen on the background, the first angle for a product whose number is not a time saved, one length per
   line of the script, cards that stay where they are when one is chosen.
9. **Waiting has a reason.** Short work goes before a long export, and a button that waits says for what and can be stopped.

## Y. The picture and the timeline as everybody knows them (ports 4630, 5430)

1. **A double-click on a text opens it for typing**, in the preview. What is typed in a hurry never runs as shortcuts there.
2. **Small things can be moved while they are selected.** Handles stand outside of them.
3. **Replace a clip:** in its own menu, by dropping a file on it with a key held, and in the search ("replace", "swap").
4. **A scene of a built ad is one thing.** Taking out or moving a shot takes its line, its texts and its captions along, or asks. A shot dragged in front of another makes room.
5. **Undo stays where one is.** It says when it would take back something in another timeline, and the history names the timeline.
6. **Cut before or after the playhead** means the main track when nothing is selected. Deleting a timeline says so and can be taken back from the message.
7. **What the apps cover** is seen while something is dragged, and looking at one app changes nothing.
8. **Messages do not cover what they are about**, and stay long enough. Lists keep their buttons inside. Numbers in messages are for people. A key that was refused is not "connected".
9. **At 1280x720** nothing is cut off without a sign. A panel that moves does not turn typing into shortcuts.

## Z. Everything can be read (the coordinator)

1. What a picture looks like is measured when it arrives: colours, how busy it is, a plain ground around the product.
2. Letters, buttons and logos in colours that can be told from what is behind them, on every ground, in the fonts and colours of the brand.
3. Product shots and closing cards arranged by one rule in every shape of frame: nothing on top of anything else, nothing under the buttons of the apps.
4. Captions and name labels off the faces.
5. The checks look at logo, product and photo too, and their repairs do not make new faults.

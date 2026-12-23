# Fifth round: work that must not be lost, and work that comes from elsewhere

Read `common.md` and `ui.md` in this folder, the shared rules at the top of `second-round.md`, "In addition" in `third-round.md` and the first lines of `fourth-round.md`: they all hold
here too. `docs/STATUS.md` says what works, `CLAUDE.md` how it hangs together.

- Nothing is installed or downloaded: no package, no model, no font, no picture. Formats of other programs are read with our own code, from what their makers publish.
- Shared files are changed with small, separate edits made directly after reading the lines. Never with a script over several files.
- Parts O and Q of the fourth round may still be at work: elements, stickers, scenes (O), takes, shots in between, `ai/like.ts` (Q).

**Report** as in the second round, at most 300 words, with the rows of `docs/FEATURES.md` you changed (state, "By hand", "With AI"). Write a point into the report as soon as it is
finished, not at the end.

## S. Exports that survive, playback that keeps up (ports 4580, 5380)

1. **An export goes on.** Today the page draws the frames, and closing it loses everything. What is drawn has to stay: the server writes in stretches of some seconds, joins them at the end
   without a seam in picture or sound, and keeps what is needed to carry on (the project as it was when the export was asked for, the settings, how far it got). After a reload, a crash
   of the page or a restart of the server, the list of exports offers "Carry on" and does so by itself when the project is opened again. Exports that waited in line survive as well. Leftovers
   of what nobody wants any more go away. Closing the window in the middle asks first.
2. **Behind other windows and overnight.** Measure an export in a tab that is really hidden (`gl/readback.ts` has a beginning) and mend whatever slows down there. On a Mac the server keeps the
   computer awake while an export runs, with what macOS brings along (`caffeinate`), and lets go when it is done.
3. **Exports in the app:** delete one, delete all that are older, how much room they take. Never a file that was not made here.
4. **Heavy sections play smoothly.** A stretch that cannot be drawn in time (several effects, blurs, nested timelines) is drawn once into a small film on the server and played from it. A
   thin line under the ruler says what is ready, what plays by itself and what would stutter. It is made while nobody touches anything, or at once with a button; one change makes exactly the
   stretch it touches old. The picture is the same as the live one, and exports, stills and what the AI sees never use it. Room is limited and the oldest go first.

## T. A desk for the sound, and timelines from other programs (ports 4590, 5390)

1. **Groups in the mixer.** Voice, music, effects, and groups of one's own: every track plays into one. A group has level, balance, mute, solo and a meter, and the repairs, tone and evening
   out that a clip has today (`audio/room.ts`, `filters.ts`, `sound.ts`: reuse them). Preview and export sound the same, and a project without groups sounds as it did before, to the
   sample. Edits, so that the copilot can do it as well.
2. **Open a timeline from elsewhere.** Premiere and Resolve write XML (`xmeml`; `core/src/timelines/toXmeml.ts` writes it already), Final Cut and Resolve FCPXML, many programs OpenTimelineIO (JSON),
   and everybody an EDL. A file dropped in the library or chosen in the menu becomes a timeline: tracks, cuts, in and out points at odd frame rates, position, size, turn, opacity,
   volume, crossfades, speed, markers, titles as text. Clips look for their files by name, length and timecode in the library, and what is missing is asked for with one folder. A list
   says plainly what could not be carried over; nothing disappears silently. A broken or hostile file ends in a plain message.
3. **Hand it on.** Besides the XML there is: OpenTimelineIO, FCPXML and EDL, each checked by reading it again with your own reader and comparing.
4. **People find each other.** If there is time left: a list of what differs between the timeline that came in and the one that is open (`core/src/compare.ts` does the comparing).

## U. Colours that stay true (the coordinator)

1. A colour that looks, grading and matching leave alone: the product. Picked in the picture, or taken from the product's own pictures.
2. Times of single words in captions, by hand and as an edit.
3. The small things left over from the rounds before.

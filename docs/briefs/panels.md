# Your part: the left panels (Media, Text, Elements, Effects, Cuts, Audio) and the brand kit
Read common.md and ui.md in this folder first. You own: `apps/web/src/editor/panels/{MediaPanel,TextPanel,ElementsPanel,EffectsPanel,TransitionsPanel,AudioPanel}.tsx`
(stubs that must keep their exported names), new files and folders beside them named `media/`, `text/`, `elements/`, `effects/`, `transitions/`, `audio/`, and the new folder
`apps/web/src/brandkit/` (export `BrandKitDialog({ open, onClose })` and `BrandButton()`; the Ads studio will use them too, so do these two first).
Not yours: Generate, Transcript and Captions panels, `panels/index.ts`. Ports 4402 and 5202.

The panel is 240 to 700px wide, usually 340, and the full height left of the picture.
- Media: the library. Folders (bins) with breadcrumb, nested, create, rename, delete, move by dragging; grid and list view; search over names, tags and descriptions; filters by kind,
  role (footage, product, b-roll, voice, music, logo, cutout…), used or unused, AI made, favourites; sort. Upload files, upload a folder, paste a link to a file, link a file on this computer
  without copying it (api.linkPath), drop files and folders anywhere on the panel, into a folder when dropped on it. Uploads under way (`useUploads`) with cancel and retry. Multi-select with
  shift and mod, keyboard (arrows, enter, delete, mod+a), rubber band if simple. Drag to the timeline (`startDrag` with type 'assets'); double click or a button adds at the playhead.
  Deleting says where the media is used before it removes anything (`remove_assets`). Per file: rename, role, tags, favourite, description, rights (source, licence, limits, expiry with a
  warning when it is over), replace the selected clip's media, transcribe, measure (pauses, scenes, beats), cut out the background, sharpen, use as product picture, use as first frame for an AI video,
  open in the source viewer, retry or relink when it failed. Large libraries: only render what is visible.
- Source viewer at the top of the Media panel (or as a larger dialog when the panel is narrow): the chosen video or sound with a plain <video>/<audio> element on its proxy, scrub bar with filmstrip or
  waveform, i and o to mark a range, and buttons to insert, overwrite, or put the marked range on top (`add_clip`: see its modes; also picture only or sound only). This is the three-point editing people know
  from Premiere, so i, o, comma (insert) and period (overwrite) must work while the viewer has focus, without breaking the timeline's own shortcuts (`lib/shortcuts.ts`, `editor/shortcuts.ts`).
- Stock, as a second tab in Media: search Pexels and Pixabay (`api.stock`, kinds, shape follows the sequence), hover plays the preview, one click imports, dragging works, author and licence kept. Without a key: say it is free and where to get one.
- Text: title presets as live previews in their real style (`TextSample`, TITLE_PRESETS, grouped), using the brand's fonts and colours when set; click adds at the playhead, drag places. "Hook ideas" for on-screen text from the marketing
  library (`hooksFor`, `fillSlots` from @cutroom/core/marketing, filled with this project's product or topic) so good words are one click away; "Write it for me" with `ask()`: 6 options for a headline, an offer
  or a call to action, from the product, the transcript of what is said, and what the person typed. Local ideas must be there without a key.
- Elements: shapes, solid colours, adjustment layer, progress bar, arrows, lines, and ready combinations for ads and clips built from existing commands as one undo step: end card (logo, line, button), offer card, before and after
  split, comparison columns, review card with stars, lower third, countdown bar, numbered list. Other sequences of the project can be dragged in as nested clips. Logo from the brand kit.
- Effects: three parts, "Looks" (LOOKS, with strength; own .cube files), "Effects" (EFFECTS by group, with what each is for), "Motion" (MOTIONS: in, out, loop, camera). Search over all. Click applies to the selected clips, dragging to a clip works,
  what is applied to the selection is marked. Make small CSS or canvas previews that give a fair idea of each; a list of names is not enough.
- Cuts: TRANSITIONS by group with an animated preview on hover, length, apply to the selected cut, to all cuts of the track, or at the playhead; remove all; beat-aware option (`snap_cuts_to_beat`), punch-ins, "Let the AI choose" (askCopilot).
- Audio: a real mixer (each audio track and track with sound: level in dB, pan, mute, solo, ducking under voices; master volume and loudness target), a voice recorder (microphone choice, 3-2-1 count-in, records while the timeline plays, level meter, take is imported with role
  voice and placed at the playhead), music (library music with beats and tempo, "find the beats", "fit the cuts to the beat"), and sound effects: built-in ones made on the spot (capability sound-effect, provider local, free), place on every cut or at the playhead.
  Links into the Generate panel (`openLeft('generate')`) for AI music and effects.
- Brand kit dialog: name, logo, colours (with a "from the logo" button that reads the main colours locally), heading and body font with preview, tone of voice, words to avoid, names the transcriber gets wrong ("heard" and "write"), website, caption style, voice. `set_brand`.

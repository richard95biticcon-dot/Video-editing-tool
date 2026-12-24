# Every feature, and where it stands

What Premiere Pro, DaVinci Resolve and the CapCut kind of app can do, group by group, against what is in this one. The comparison and its sources are in
[`research/editing-software-features.md`](research/editing-software-features.md); the plan is in [`SCOPE.md`](SCOPE.md).

- **State.** *Built*: in the app and reachable today. *Partly*: works, with the limit named in the row. *Not yet*: planned. *Left out*: on purpose, with
  the reason. What was tried, and how, is in [`STATUS.md`](STATUS.md): so far with made-up footage and without real vendor keys.
- **Need.** How much clips and ads depend on it: must, should, could.
- **With AI.** Names in `code_style` are edits that the buttons and the copilot share. The copilot can also do everything in the "By hand" column that has
  such a name.

| Group | Built | Partly | Not yet | Left out |
| - | -: | -: | -: | -: |
| [Media and ingest](#media-and-ingest) | 27 | 2 | 1 | 3 |
| [Timeline editing](#timeline-editing) | 40 | 0 | 0 | 0 |
| [Trimming](#trimming) | 17 | 0 | 0 | 0 |
| [Speed and time](#speed-and-time) | 10 | 0 | 0 | 0 |
| [Transform and layout](#transform-and-layout) | 20 | 0 | 0 | 0 |
| [Compositing, masks and keying](#compositing-masks-and-keying) | 15 | 0 | 0 | 3 |
| [Color](#color) | 16 | 0 | 0 | 2 |
| [Effects](#effects) | 14 | 2 | 0 | 1 |
| [Transitions](#transitions) | 8 | 0 | 0 | 0 |
| [Titles and graphics](#titles-and-graphics) | 24 | 0 | 0 | 0 |
| [Captions](#captions) | 17 | 0 | 0 | 0 |
| [Audio](#audio) | 27 | 2 | 0 | 3 |
| [AI assist](#ai-assist) | 34 | 0 | 1 | 0 |
| [Generative](#generative) | 19 | 1 | 0 | 0 |
| [Export and delivery](#export-and-delivery) | 17 | 2 | 2 | 1 |
| [Project and workflow](#project-and-workflow) | 15 | 1 | 4 | 0 |
| [Shortcuts](#shortcuts) | 9 | 0 | 0 | 0 |
| **All 360** | **329** | **10** | **8** | **13** |

## Media and ingest

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| File import | Bring in video, audio, images and documents by picker or drag and drop | Drop files anywhere, or Import | Attach files to a message, or name a path on this computer | must | Built |
| Folder import | Whole folders arrive with their structure kept as bins | Drop or choose a folder; its folders are kept, and it opens by itself. A film that broke off while it was copied is named, with what to do |  | must | Built |
| Wide codec support, including variable-frame-rate phone video | Accepts what phones, screen recorders and cameras produce | Automatic: awkward files get a smooth copy on arrival |  | must | Built |
| Camera RAW and log | Decodes BRAW, ProRes RAW, ARRI and similar | iPhone and other HDR video is handled. A RAW photo (CR3, NEF, ARW, DNG and others) comes in as the finished picture that the camera keeps inside it, and its JPEG twin stays out. RAW video is not read. Tried only with files made for it |  | could | Partly |
| Stills with transparency, SVG, layered files | Logos, cut-outs, packaging art | PNG, WebP, photos from an iPhone (HEIC), and SVG, which the browser draws where the ffmpeg on this computer cannot. A Photoshop file gives its layers and groups as pictures that lie where they lay: right-click it, "Take the layers apart". Its effects and smart filters are named, not drawn | `get_layers`, `take_layers`, `place_layers` | must | Built |
| Import from a link | Paste a YouTube, Drive or podcast link | A file, a shared file on Drive, Dropbox or OneDrive, the episodes of a podcast, or a path on this computer. YouTube and the like say what to do instead. No real sharing link was tried | `import_from_web` | should | Partly |
| Product page import | Reads name, price, images, claims and reviews from a store page | Ads studio: paste the address of the page, or notes as you would write them. Without a key it finds name, price, offers, the last day to order, reviews with their names, pictures, and the look of the shop for the brand kit: colours, typefaces, fitting captions. A yes to each | Claude fills in what is only said in the text | must | Built |
| Documents to work from | Briefs, scripts, brand guides, reviews and tables: Word, PowerPoint, Excel, OpenDocument, PDF, RTF and text | Drop them into the library and open them in a window. On the product step of an ad a brief is read without a key: product, people, tone and words to avoid, with a yes to each, and its pictures. Tried with files made here, never with a real client's brief | `read_document`; the pages of a PDF can be looked at for a price that is asked about | should | Built |
| Brand and product library across projects | Reuse logos, packshots, music | Brand kits, products, logos, titles, caption styles and other pieces are kept for every project ("Yours") | `use_from_shelf`, `save_to_shelf` | should | Built |
| Proxy media | Light copies for smooth scrubbing | Automatic |  | must | Built |
| Export from originals | Swaps proxies for full quality at render | Automatic |  | must | Built |
| Bins and folders | Organize media | Folders in the library | Sorts media into folders | must | Built |
| Smart bins, saved searches | Folders that fill themselves by rule | The bookmark beside the search field keeps a search with its filters beside the folders. It fills itself | `save_search` | should | Built |
| Order of filming | Clips of several phones and cameras in the order of the day | Library, order "Filmed": by the time each file was filmed, which File details names. The clock of the camera counts. Tried only with files made for it | `get_library` in that order | should | Built |
| Metadata, color labels, ratings | Sort and filter takes | Roles, tags, notes, favourites, and seven colours to sort and filter by. No stars | Tags and describes what it sees; `set_asset` | should | Built |
| Automatic transcription with word times | Text for every spoken file | Read what is said, or take a transcript you have: an .srt or .vtt of any name, and the names in it become the speakers. Every model says what it is good at and what it costs | Five services, or a free model in the browser; `transcribe` | must | Built |
| Speaker identification | Labels who is talking | The script shows who speaks. "Who is who" has a picture of every camera angle with a name at each face: say once whose face it is, and framing and name labels go by it. Click a name to change it, to join two voices, or to choose a colour. Voices are told apart by how they sound, free on this computer, and surer when you say how many people speak; ElevenLabs does it with a key | `tell_voices_apart`, `name_speaker`, `set_speaker`, `set_face` | must | Built |
| Search footage by content | Find "hands opening the box" or a spoken phrase | Search by name, tag, description and spoken words | `sort_media` lets Claude look at the files and write down what they show, with the price first; then the search finds it | should | Built |
| People bins | Groups footage by face |  |  | could | Not yet |
| Shot detection | Splits a long file at its existing cuts | Automatic; cut points show in the source viewer |  | must | Built |
| Slate reading | Reads clapperboards | Film-set workflow; clip and ad footage is rarely slated |  | - | Left out |
| Relink missing media | Repairs moved or renamed files | "Find missing files…" looks through a folder by name, length and timecode, for as many files as are lost. Or use another file instead, which keeps the clips as long as they are | `find_missing_files`, `replace_missing` | should | Built |
| Waveforms, thumbnails, hover scrub | See sound and picture at a glance | Move over a tile to skim it |  | must | Built |
| Sync separate sound to picture | Lines up a lapel mic or second camera by waveform | Select the clips, right-click, Line up by sound. It says how sure it is, and moves nothing that does not fit | `line_up_recordings` | should | Built |
| Source viewer with in and out, subclips | Pick the good part before it reaches the timeline | Double-click a file. In and out points; Insert, Overwrite, On top, At the end; Ctrl+U saves the marked part under a name | `save_subclip` | must | Built |
| A passage as a video of its own | Part of a timeline becomes a new one, in any shape | Select words in the script, or mark a part of the timeline: Make its own video | `copy_passage`, `keep_ranges` | should | Built |
| Stock library | Footage, music, images | Free stock tab: video and pictures from Pexels and Pixabay with your keys (both are free), music and sounds from Openverse without one | `search_stock`, `import_stock`; finds stock for a line of the script | should | Built |
| Record camera, screen, voice | Capture inside the app | The camera button beside Import: camera, screen or both, with microphone and prompter. Takes are saved every second. In the storyboard: Film the script | `open_recorder`, `add_recording`; camera and microphone stay off until the person clicks | should | Built |
| Remote multi-guest recording | Studio-quality remote interviews | A separate product; import its files instead |  | - | Left out |
| Take scoring, duplicate detection | Ranks takes and flags near-identical ones | Find doubles compares files by picture and sound, and says which one is best and why. In the first cut the last good take stays | `find_doubles`, `first_cut` | should | Built |
| Live capture, tape, tethering | Ingest from hardware | These workflows start from files |  | - | Left out |
| License and rights field per asset | Records source, license, allowed destinations, expiry | Details and rights, with an expiry date | Warned about before export | must | Built |
| Auto-tag shots by role | Product, demo, talking head, B-roll, testimonial | Say what each file is: a free guess from the picture and sound, or Claude looks, with the price first. You confirm | `sort_media` | must | Built |

## Timeline editing

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Multitrack timeline | Stack picture, text and sound | Any number of tracks | Same commands | must | Built |
| Insert and overwrite | Push later clips along, or replace what is there | Drag modes, comma and period. Music, titles and layers that lie over the place go on in one piece. While dragging it says what would be lost | Same commands | must | Built |
| Swap two shots | Change their places without losing one | Drag one between two others, "Swap places", Ctrl+Shift+Left and Right. On the beat every cut stays where it is | `swap_clips` | must | Built |
| Replace, fit to fill, place on top, append | Named drop modes | Replace, overwrite, append. Fit to fill with `/` in the source viewer, by dropping with Ctrl+Alt, or from the menu of a gap | Same commands, `fit_to_fill` | should | Built |
| Lift and extract | Remove a range, leaving or closing the gap | In and out points, then remove with or without closing the gap | `delete_ranges` | should | Built |
| Split | Cut at the playhead | S, or the blade. "Join clips" puts two parts that belong together into one again | `split_clip`, `join_clips` | must | Built |
| Ripple delete, close gap | Remove and close up | Shift+Delete; close gaps | `delete_clips`, `close_gaps` | must | Built |
| Snapping | Edges stick to cuts, markers and playhead | Edges, playhead, markers, beats | `snap_cuts_to_beat` | must | Built |
| Linked picture and sound | Move, trim and split together; unlink when needed | Link and unlink. A shot and the sound that was taken off it stay in step and count as one; Alt and a click picks only one of the two | `link_clips` | must | Built |
| Source patching, track targeting | Choose which tracks receive an edit | Drag the small tray onto a track: new clips go there | `set_target` | could | Built |
| Track lock, mute, solo, hide, sync lock | Protect or isolate tracks | Lock, mute, solo, hide, and protect from AI. Sync lock is not there | Protected tracks are refused | must | Built |
| Magnetic main track | Main story track never has gaps | P keeps the main track closed up | `keep_closed_up` | should | Built |
| Nests, compound clips | Fold many clips into one | Make one clip of several, put another timeline in, take one apart again. The clip shows the pictures inside, and a double click opens it at that moment | `nest_clips`, `add_sequence`, `unnest_clip` | should | Built |
| Several sequences per project | Many cuts from the same media | Menu at the left of the timeline. A new one takes the shape and the frame rate of its first shot | `create_sequence`, `duplicate_sequence` | must | Built |
| Markers | Notes, beats and chapters on the ruler | M, and M again to name it; notes, beats and to-dos. Chapters go along with every cut and leave with what is cut away. They go into exported MP4, MOV, WebM and MP3 files, and can be copied as a list for YouTube | `add_marker` | must | Built |
| Enable or disable a clip | Keep it but hide it | The eye in the Inspector | `set_clip` | should | Built |
| Copy and paste attributes | Give one clip's look to others | Copy, then Paste look: all of it, or only the colour, the place, effects, motion, keyframes, mask, letters or sound | `paste_attributes` | must | Built |
| Cut, copy and paste clips | Within a sequence or into another one | Also between sequences | `paste_clips` | must | Built |
| Select many clips | Drag a box, or take everything to the right | Drag a box; select forward; everything on a track with Shift+A |  | must | Built |
| Match frame | Jumps from a clip to the same frame of its source | F shows the frame of a clip in its file, Shift+R finds it on the timeline again | `show` | should | Built |
| Replace media, keep effects | Swap the shot; keep timing and motion | Drop on a clip with a key held, or the menu | `replace_media` | must | Built |
| Adjustment layer | One effect over many clips | Elements. An effect that is clicked with nothing selected goes over the whole video on one | `add_adjustment` | should | Built |
| Take selector | Several alternates stacked in one slot | Inspector, Takes: every version stays with its clip; Alt+Down and Alt+Up go through them, the clip shows how many there are | `next_take`, `set_takes`, `keep_take` | should | Built |
| J and L cuts | Sound leads or trails the picture | Drag a cut with Alt, choose "Sound only" in the trim view, or take "J cut" or "L cut" from the menu of a clip. Cuts, Rhythm lets the voice come first at every cut of a conversation where somebody else begins to speak | `voice_first`, `roll_edit`, `trim_clip` and `detach_audio` | must | Built |
| Text-based editing | Delete words and the video follows | Script panel: delete words. A word or a whole passage can be written the way it was said, at one place or wherever it was heard, and words that nobody wrote down get their own times and captions. Sounds that nobody wrote down are marked. A sentence can be cut out of every video of the project at once, and a passage becomes a video of its own | `cut_words`, `fix_words`, `add_missed_words`, `copy_passage` | must | Built |
| Paper edit | Build a cut from chosen transcript lines | Script, Cut on paper: choose lines from all recordings and put them in order, or have a first cut of a chosen length proposed. Lines of a sound recorder bring the cameras that ran beside it. The timeline gets the shape of the recording, or another one | `first_cut`, `set_paper_cut`, `build_paper_cut` | should | Built |
| Sequence index | Searchable list of every edit | Ctrl+F: every clip in a list that can be searched, sorted out by kind and selected | `get_timeline` | could | Built |
| Storyboard or beat view | The ad as cards: hook, problem, demo, proof, offer | Ads studio, script and storyboard | Claude writes it | should | Built |
| Undo, redo, history panel | Step back through everything | A list of steps, each with the timeline it was made on. In the editor the keys take back what was done on the open timeline. The steps of the last six days are still there after a reload or a look at the start page, in the same browser, and every timeline opens where it was left | One step per request | must | Built |
| Multicam sync | Groups angles by sound or timecode | Select the recordings, right-click, Cut between these cameras: whoever speaks is shown. By sound, not by timecode | `cut_between_cameras` | should | Built |
| Angle viewer, live switching | Cut between cameras while playing | Inspector, Cameras: what every camera filmed at this moment. Press one, also while it plays, for the whole shot or from here on. The plus shows it beside the other one, and takes it out again | `show_camera`, `hide_camera` | could | Built |
| AI speaker switching | Cuts to whoever is talking | Select the recordings, right-click, Cut between these cameras. Goes by everybody's own microphone, by the voices in one recording, or by the mouths. Each voice can be heard and named right there. Everybody is seen now and then, side by side where no camera shows them all, and the picture can follow a moment after the voice | `cut_between_cameras` | should | Built |
| Beat detection | Marks music beats for cutting | Found by themselves as soon as a song lies on the timeline: a dot for every beat, a larger one for every bar, and edges stick to them | `snap_cuts_to_beat` | should | Built |
| Cut many shots to a song | Lays a folder onto the beat in one go | "Cut to music" from the menu of films or of a song, Cuts or the search. Shows the plan first: long shots where the song is quiet, short ones where it is full, the best seconds of every film, real slow motion, in the order of filming | `cut_to_music` | should | Built |
| Grouping | Treat several clips as one | Group and ungroup, with a key | `link_clips` | should | Built |
| Gap, black and flash-frame check | Finds accidental holes and slivers of 1 to 3 frames | Check before export: holes, scraps, and a shot that only flashes up beside a cut, each with a button that puts it right. Ads and clips that the app builds have no gaps, and stay without them ("Without gaps") | `check_video` | must | Built |
| Timeline compare | Shows what changed between two versions | Versions, "What changed": every difference in words, and "Take this back" for each | `compare_versions`, `take_back_changes` | should | Built |
| Duplicate by modifier drag | Copy while moving | Alt and drag |  | should | Built |
| Zoom and navigation | Fit timeline, zoom to cursor, jump between cuts | Plus, minus, fit, wheel |  | must | Built |
| Mixed frame rates and sizes | 24, 25, 30 and 60 fps media play correctly together | Automatic |  | must | Built |

## Trimming

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Drag edges to trim | Shorten or extend a clip | Drag an edge, or type the length. What ends together on a card goes together; Alt moves one thing alone | `trim_clip` | must | Built |
| Ripple trim | Later clips follow the trim | Drag with the ripple key | `trim_clip` | must | Built |
| Rolling edit | Moves the cut; total length stays fixed | Tool N | `roll_edit` | should | Built |
| Slip | Changes which part shows; position stays fixed | Tool Y | `slip_clip` | should | Built |
| Slide | Moves a clip between its neighbors | Tool U | `slide_clip` | could | Built |
| Trim to playhead (Q and W) | Cuts to the playhead and closes up | `[` and `]`, or Q and W with the keys of Premiere or CapCut | `trim_clip` | must | Built |
| Extend edit to playhead | Stretches the selected edge to the playhead | E brings the nearest edge to the playhead | `extend_edit` | should | Built |
| J, K, L trimming | Trim live while playing | Choose an edge with W, then J or L run on and K cuts there | `trim_clip`, `roll_edit` | could | Built |
| Two-up trim view | Shows both sides of the cut | W, a double click on a cut, or dragging an edge: the last picture before it and the first one after | `look` with `cuts` | could | Built |
| Frame nudge, typed trim | Exact moves by key or number | Arrows, or type a number |  | must | Built |
| Silence removal | Cuts pauses over a set length | Cut out the pauses, or go through a list of them and keep those that are meant, for good. Laughs and other sounds without words stay. A cut close to a change of camera lands on it, so no single frame of the other person is left | `tighten_speech`, `keep_pauses` | must | Built |
| Filler-word removal | Cuts "um" and "uh" | Same place, one switch | `tighten_speech` | must | Built |
| Repeats and bad takes | Keeps the best of several attempts | Script, Clean up: lines that were said twice or only begun | `cut_repeats` | should | Built |
| Pacing control | One setting for how tight the cut is | Longest pause to keep | `tighten_speech` | must | Built |
| Sentence-safe cuts | Never starts or ends mid-word or mid-thought | Edges snap to words | Always | must | Built |
| Hide jump cuts | Smooths a cut inside one shot | Smooth cut (Cuts, Transitions): both pictures are bent towards each other for a quarter of a second, the sound cuts hard. "Smooth the jumps" does it for all of them: Cuts, Rhythm; Inspector, Do it with AI; Clips studio, Style. Another camera that ran at that moment hides it best, which is offered right after words were cut out. Or a punch in between sentences | `smooth_jumps`, `cover_jumps`, `set_transition`, `punch_ins` | could | Built |
| Cut down to a target length | 60 s master to 30, 15 and 6 s | Shorter version: pick the lines that stay | Claude picks them and says why | must | Built |

## Speed and time

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Constant speed | Faster or slower, with the sound that is linked to it | Inspector, Speed. It says how slow a film can go with real pictures (12.5% at 240 a second) and plays it so with one press | `set_speed` | must | Built |
| Reverse | Plays backwards | Inspector, Speed | `set_speed` | should | Built |
| Freeze frame | Holds one frame | Freeze frame. A slow zoom rests while it lasts | `freeze_frame` | should | Built |
| Speed ramps | Speed changes inside a clip | Points on a speed line | `set_speed` with a ramp | should | Built |
| Ramp presets | Named curves such as montage or hero | 14 curves as pictures, and a button that lays their moment on the picture under the playhead | `set_speed` | should | Built |
| Rate stretch | Drag the edge to change speed | R, then drag an edge | `stretch_clip` | should | Built |
| Smooth slow motion | Invents in-between frames | Inspector, Speed, Smooth: follows what moves, or fades. Free, on this computer; the clip shows it when it is there | `repair_picture` | could | Built |
| Keep pitch | Voices stay natural when retimed | On by default |  | must | Built |
| Fit to duration | Retimes a clip to fill a slot | Type the length you want | `stretch_clip` | should | Built |
| Pace of a whole video | Talk 3 to 12 % faster without sounding hurried: shots, voices, titles, captions and cuts together, while music keeps its speed | Inspector with nothing selected, Pace; Clips studio, Style, Pace | `set_pace` | should | Built |

## Transform and layout

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Position, scale, rotation, anchor | Basic framing | Handles in the picture, or numbers | `set_clip` | must | Built |
| Crop | Trims picture edges | Inspector, Crop | `set_clip` | must | Built |
| Aspect presets | 9:16, 4:5, 1:1, 16:9 | 9:16, 4:5, 1:1, 16:9, 2:3, or the shape of the first shot | Makes a version in every shape | must | Built |
| Auto reframe | Follows the subject into a new shape | Follow people, in a shot of two whoever speaks; where no face is seen it goes with what moves, and it says which shots it could not help. Tried on drawn films only where nothing but movement leads it | `auto_reframe`, free in the browser | must | Built |
| Show it whole on a blurred copy | Upright films in a wide video lose nothing | "Show them whole" for all of them, or "On blur" for one clip | `show_whole` | should | Built |
| Active-speaker framing | Crops to whoever is talking; stacks when two talk | Cuts to whoever speaks, in the rest before a word; both share the frame while they talk at once or trade short lines, and captions stand on the line between them. Goes by who is who, by the mouths, and by the voices where the transcript tells them apart. Tried on drawn faces, not on a real conversation | Follow people, Clips studio; `auto_reframe`, `set_face` | must | Built |
| Split, stack, picture-in-picture | Two or more pictures at once | Two to four shots in one frame: one above the other, side by side, a grid, small in a corner or on top. From the menu of clips or files, Elements, or Inspector, Split screen. The line between them can be dragged, and one shot can be moved, replaced or taken out while the others make room. Cameras that filmed the same moment stand beside each other in step. In the Clips studio whoever the camera shows alone fills the frame | `split_screen`, `camera_and_screen`, `find_camera_picture` | must | Built |
| Screen plus face | Demo on top, presenter below | Inspector, Camera and screen; "Add as screen with camera" in the library; the framing "Screen" in Clips | `camera_and_screen`, `find_camera_picture` | should | Built |
| Blurred or colored fill | Fills the space around wide footage | Background: blur or colour | `set_clip` | must | Built |
| Platform safe-zone overlay | Shows where app buttons cover the picture | Eye menu above the timeline, and by itself while something is dragged onto a covered place | Titles and captions keep clear by themselves | must | Built |
| Guides, alignment, canvas snapping | Line things up | Guides; edges snap in the picture |  | should | Built |
| Look closer at the picture | See an edge, place something exactly | Z, a pinch, the wheel with Ctrl or Command, or the percentage at the picture. The middle button moves it. Everything that is done in the picture works there too |  | should | Built |
| Keyframed motion | Animate any transform | The diamond next to a value | `set_keyframes` | must | Built |
| Automatic punch-ins | Small zoom on emphasis | Punch in | `punch_ins` | must | Built |
| Slow zoom on stills | Keeps product photos moving | Zooms, pans and tilts, which cross what lies outside the frame. The pieces of a cut clip go on with one move | `set_motion` | should | Built |
| Stabilize | Removes shake | Inspector, Steady the shot, with strength. It says how much closer the picture comes | `steady_shot` | should | Built |
| Lens correction | Straightens wide-angle bend | Effects, Repair, Straighten lens. One slider, no list of cameras | `add_effect` | could | Built |
| Linked multi-format versions | One edit in four shapes; changes carry over | "Update the others" makes the other shapes again from the changed one, when asked. What was put in its place there by hand stays, and those that somebody has worked on are named first. One that is behind says so above its timeline, in the list and before it is exported | `update_versions` | should | Built |
| Flip, mirror | Reverses the picture | Flip buttons | `set_clip` | should | Built |
| Corner pin | Maps a picture onto a surface | Inspector, "Put something on a screen in it": four corners on the picture, pulled onto the edges next to them | `lay_on_thing` | could | Built |

## Compositing, masks and keying

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Opacity, blend modes | Mix layers | 18 blend modes | `set_clip` | must | Built |
| Shape masks with feather | Show part of a picture | Inspector, Mask: box, oval or a straight edge, with corners to pull and a knob to turn it, in the picture | `set_clip` | should | Built |
| Pen mask | Hand-drawn mask | Inspector, Mask: corners and curves on the picture. It can move over time and follow something | `draw_mask` | could | Built |
| Mask tracking | The mask follows the subject | Inspector, Follow something, then Show only this | `follow_thing` | should | Built |
| AI object mask | Click a subject to cut it out | Click on it in any picture of a clip; more clicks correct it later. Free, in the browser | `remove_background` with clicks | should | Built |
| Video background removal | No green screen needed | People by themselves and anything else with a click, free in the browser, or a paid model | `remove_background` | should | Built |
| Product image background removal | Clean cut-out from a photo | Same; plain backdrops need no model | `remove_background` | must | Built |
| Chroma key | Green screen | Inspector, Green screen | `set_clip` | should | Built |
| Track matte, luma matte | One layer masks another | Inspector, "Inside the layer above": a clip is only seen inside a title, a shape, a cut-out, or where something is bright or dark. Video inside of letters | `show_inside`, `fill_letters` | could | Built |
| Motion tracking | Pins a label or sticker to a moving thing | Draw a box, and a title, sticker or picture stays with it, grows and turns with it. It finds the thing again after it was covered, and leaves a note where it is not sure. Where it slipped, drag it back: for that moment, from there on, or everywhere | `follow_thing`, `follow_rest` | should | Built |
| Object removal | Erases a thing from a shot | "Take something out": name it or click on it. In pictures by describing the change | `remake_clip` | could | Built |
| Text behind the subject | Headline between person and background | Menu of a title, Put behind the person. Stickers under the title are covered by the person too | `put_text_behind` | should | Built |
| Extend the frame | Paints beyond the edges to fit a new shape | "Paint beyond the edges". Blur or a plain colour around the shot are free | `remake_clip` | should | Built |
| Depth blur, rack focus | Fakes lens focus | Cinema finishing with little effect on clips or ads |  | - | Left out |
| Relighting | Adds light after the shoot | Narrow use and heavy compute |  | - | Left out |
| Node compositing, 3D scenes | Full visual-effects workspace | A different product; import finished shots with alpha |  | - | Left out |
| Cut-out shadow, outline, glow | Makes a cut-out sit in the scene | Border, corners, shadow, and "Line around a person or thing" in one step | `set_clip`, `line_around` | should | Built |
| Screen or product replacement | Swaps what is on a phone screen or label | The same: what you choose lies on the screen, poster or label and goes with it, with its light and its edges. Where it slipped, pull a corner: for that moment, from there on, or everywhere. Fingers in front of it are covered. No filmed phone was tried yet | `lay_on_thing` | could | Built |

## Color

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Basic correction | Exposure, contrast, temperature, tint, saturation | Inspector, Colour | `set_color` | must | Built |
| Auto color | One-click balance | Balance, beside the colours | `match_color` | should | Built |
| Color wheels | Lift, gamma, gain | Three wheels | `set_color` | should | Built |
| Curves | Tone and per-channel curves | Four curves | `set_color` | should | Built |
| One-color adjustment (HSL) | Change only the greens, or the brand red | Eight colour bands | `set_color` | could | Built |
| Shaped color windows | Corrects one area | "Correct one place": light, contrast, warmth and colour of an oval or a box, or of all but that. It can follow something | `add_effect`, `follow_thing` | could | Built |
| LUT import | Loads a .cube look | .cube files | `set_color` | should | Built |
| Looks with strength | Named styles and a strength slider | 11 looks with strength | `set_color` | must | Built |
| Scopes | Waveform, vectorscope, histogram | Waveform, parade, vectorscope and histogram beside the picture | `look` with numbers | should | Built |
| Match shots | Makes two shots look alike | Match to: a clip, or a picture or video from your media | `match_color` | should | Built |
| HDR phone and log handling | Converts HDR phone video so it does not look washed out | Automatic |  | must | Built |
| HDR and Dolby Vision mastering | Delivers in HDR | Social clips and ads deliver in standard range |  | - | Left out |
| Node grading | Color as a graph | Specialist tool; an effect stack covers the need |  | - | Left out |
| Reference stills | Save and compare frames | Shift+H keeps the picture, H lays it beside the one of now, "Match the clip to it" | `keep_still`, `match_color` | could | Built |
| Grade a whole sequence or group | One change across many shots | Adjustment clip over the whole video | `add_adjustment` | should | Built |
| Video noise reduction | Cleans dark, grainy footage | Inspector, Repair the picture, Less noise: three strengths, worked out over several frames. Or the effect of the same name, which shows at once | `repair_picture`, `add_effect` | could | Built |
| Film look, grain | Adds texture | Film grain, old film | `add_effect` | could | Built |
| Product-color guard | Keeps packaging color true after looks | Color, "Colors that stay": pick up to four on the picture. Looks, saturation, wheels, curves and hues leave them alone; light and white balance still count | `set_color` with `keep`; `read_colors` reads the color of a place in the picture | should | Built |

## Effects

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Effect library | Blur, glow, distort, stylize | 41 effects | `add_effect` | must | Built |
| Effect stack | Reorder, bypass, remove | Order, switch off, remove | `set_effect` | must | Built |
| Keyframe any setting, with easing | Animate effects over time | Every number | `set_keyframes` | must | Built |
| Graph editor | Shape motion by curve | Curve editor for every step | `set_keyframes` with easing | should | Built |
| Saved effect presets | Reuse a look | Looks and sets of effects are kept under "Yours" in the Effects panel | `save_to_shelf`, `use_from_shelf` | should | Built |
| In, out and loop animations | One-click entrances and exits | 28 motions | `set_motion` | must | Built |
| Blur a face or number plate | Privacy | Follow something: blur, pixelate or cover it wherever it goes. Hide faces: everybody, or only those you choose. The face finder has not run on real footage here | `follow_thing`, `hide_faces`, `follow_rest` | should | Built |
| Social effects | Glitch, shake, VHS, light leak | Glitch, shake, VHS, light leak | `add_effect` | should | Built |
| Weather and particles | Snow, rain, sparks over the picture | Effects, Atmosphere: snow, rain, mist, confetti, sparkle, soft lights, embers and dust, each with its amount, size and speed. They fall on through every cut | `add_effect` | could | Built |
| Beauty and retouch | Skin and face changes | Effects, Repair, Smoother skin: blotches go; pores, eyes and hair stay. A brighter face with Correct one place, which follows it. No reshaping, no make-up | `add_effect`, `follow_thing` | could | Partly |
| Stickers, GIFs, emoji | Social graphics | Elements, Stickers: 61 of our own in your colours, some with your words, each with a small movement. A see-through GIF or WebP loops | `add_sticker`, `set_sticker`, or makes one as a picture | should | Built |
| Third-party plug-ins | Effects from other vendors | Large platform cost with no launch benefit |  | - | Left out |
| Upscale | Raises resolution | Sharpen a picture or video | Paid models | should | Built |
| Flicker removal | Fixes lamps and screens that pulse on camera | Inspector, Repair the picture, No flicker: takes out the pulse and the bands of lamps. Bands that crawl slower than once a second stay | `repair_picture` | could | Built |
| Deblur, sharpen | Rescues soft footage | Sharpen effect | Paid models | could | Partly |
| Preview cache | Heavy sections still play smoothly | By itself when nothing is being done, or View, Draw heavy sections now. On the ruler green is ready and orange may stutter |  | should | Built |
| Visual effect previews | See an effect before applying it | Previews run on your own clip |  | should | Built |

## Transitions

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Dissolve, dip to color | Soft changes | Cuts panel | `set_transition` | must | Built |
| Slide, push, zoom, whip | Energetic changes | 18 transitions, with a preview of each | `set_transition` | must | Built |
| Default transition, apply to all | Speeds up repeat work | On every cut | `set_transition` | should | Built |
| Length, alignment, handles | Controls where it sits on the cut | Inspector, on the cut | `set_transition` | should | Built |
| Fix missing handles | Fills frames that do not exist | Select a transition without spare pictures: cut frames off, or film the missing ones | `film_on` | could | Built |
| Generated transition between two shots | AI move from the last frame to the next first frame | Cuts, "Film a shot in between"; menu of a clip; menu of a transition | `film_on`: from the last picture of one shot to the first of the next | could | Built |
| Audio crossfade | No clicks at cuts | Automatic with a transition; fades by hand | `set_transition` | must | Built |
| Transition with matched sound | Whoosh on the whip | Sound row under Cuts: eight sounds, a whoosh, a riser or a bass drop for example, whose loudest moment falls on the cut | `cut_sound` | should | Built |

## Titles and graphics

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Text layers | Titles anywhere | 15 styles. Words are never cut in two | `add_text` | must | Built |
| Own fonts | Upload brand fonts | Add a .ttf, .otf or .woff2 file | Uses them by name | must | Built |
| Shapes and lines | Boxes, arrows, bars | Rectangle, circle, triangle, arrow, star, line, progress bar, and 15 drawn marks. Any one can become any other | `add_shape`, `set_shape`, `add_mark` | must | Built |
| Route on a map | A line that travels from place to place | Elements, Drawn, Route: click the places on a map or a photo. A plane, car, train, boat, pin or dot goes ahead of a full, dashed or dotted line; places can be pulled, added and taken away | `add_route`, `set_route` | could | Built |
| Templates with editable fields | Prebuilt graphics | Title styles, fifteen graphics and eight scenes; every word and colour can be changed. A ready product ad has blanks to type into or to fill from a price list | `add_text`, `add_card`, `set_card`, `add_ready_scene`, `fill_scene` | should | Built |
| Lower thirds | Name and role | Name and role, also as a scene, and one click for a label on everybody who speaks, only while they are in the picture, at one height, never on a face or the captions | `add_text`, `add_name_labels`, `add_ready_scene` | should | Built |
| Animated text | Words that move | In, out and loop | `set_motion` | must | Built |
| Brand kit | Fonts, colors and logo applied everywhere | Logo, colours, fonts, the weight of headings, an own look for captions, tone, words to avoid, spellings, the show and cover of a podcast. Several kits can be kept, one of them for new projects. Captions and headlines of clips and ads come in its colours and fonts by themselves, and stay readable on them | Used in everything it writes and makes; `use_from_shelf` | must | Built |
| Linked styles | Change once, update every title | Text panel, Styles, or Inspector, Text: change one title, "Update all 12" | `set_text_style`, `follow_text_style` | should | Built |
| Hook headline | Big line for the first 3 seconds | Hook styles and 79 hook patterns. The headline of clips has six looks in the colours of the brand, its size, its height and how long it stays | Writes them for this video; `set_headline` | must | Built |
| End card and call to action | Button, offer, logo, web address | Button with your words, end card, website. It takes the cut-out of the product, the version of the logo that can be seen and a colour of the brand by itself, and is arranged anew in every shape. One end card goes into all videos at once, also with the music played on to its end | Part of every ad it builds; `share_end_card` | must | Built |
| Price and offer badges | "$29 today only" | Price and offer badges, and a price that drops | `add_text`, `add_card` | should | Built |
| Progress bar | Shows time left | Elements | `add_shape` | could | Built |
| Audiogram | A moving waveform for a recording with no video | Elements, Sound wave. The Clips studio makes whole clips from sound-only recordings | `add_card`, `build_clips` | could | Built |
| Countdown timer | Urgency or steps | As a ring, a clock, or the days to a date | `add_card` | could | Built |
| Social post mock-ups | Comment bubble, chat, review card | Comment, review, chat, notification, search bar and poll | `add_card` | should | Built |
| Before and after | Split screen with a moving divider | Elements, Before and after: two clips or pictures with a line that moves between them | `before_after` | should | Built |
| Callouts, arrows, highlights | Point at a feature | Elements, Drawn: 15 marks by hand (arrows, circles, underlines, brackets, highlighter) that draw themselves | `add_mark` | should | Built |
| Layouts that adapt to shape | Titles stay pinned when 9:16 becomes 1:1 | A version in another shape moves text and people to fit, and keeps titles off faces and products | `duplicate_sequence` with a shape | must | Built |
| Fill from a spreadsheet | One template, many rows | Fill from a table: a CSV or Excel file or pasted cells. Columns are found by their headings, by what stands in them and by the blanks they fill, every copy is arranged for its own words, and prices keep their currency. With a preview, up to 60 at once. {fields} in texts, and pictures by file name, both also inside scenes | `fill_table`, `set_column` | should | Built |
| Logo reveal | Animated brand sign-off | Elements, Graphics, Sign-offs: five ways for your logo, or the cover of your podcast, to arrive, as pieces you can change | `sign_off` | could | Built |
| Legal and disclosure text | Readable small print | Notice styles; checked for size and time before export | Adds the notice a rule asks for | must | Built |
| Charts from speech | Spoken numbers become graphics | Elements, "Numbers somebody says": bars, line, ring or a counting number at the moment they are said, as they were said. Numbers written as words are read in English only | `find_numbers`, `add_card` | could | Built |
| Motion graphics from a prompt | Describe it, get an editable graphic | Eight scenes to fill in without a key | `make_scene`: builds a small scene, checks it, looks at it and corrects it; every piece stays editable | should | Built |

## Captions

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Speech to captions | Automatic subtitles | Captions panel. Lines are as full as the font allows, and none only flickers | `add_captions` | must | Built |
| Caption editor | Fix text and timing, split, merge | Captions panel and Inspector; the times of single words by dragging or tapping along; "Go over them with Claude" for what was misheard, with every change to accept or refuse. A caption can be written where there is none. In the Clips studio under Words, without opening the timeline | `edit_caption`, `edit_captions`, `merge_captions`, `add_caption`, `set_word_times` | must | Built |
| Word-level timing | Each word has its own time | Automatic from the transcript | Always | must | Built |
| Spoken-word highlight | The current word lights up | Styles with a moving highlight, or whole phrases that light up as they are said | `set_caption_style` | must | Built |
| Single-word captions | One word at a time | Words per caption: 1 | `set_caption_style` | must | Built |
| Caption style presets | Looks that can be saved | Thirteen ready-made styles, one of them for conversations, and your own under a name in every project, in both studios and the brand kit. "Make this the look of new captions"; finished clips take it with one button | `set_caption_style`, `set_usual_captions`, `hand_on_look`, `save_to_shelf`, `use_from_shelf` | must | Built |
| Keyword emphasis, emoji | Colors or enlarges key words | Click a word, or let the app pick out the strong ones without a key; one emoji per caption where it fits | `pick_out_words`, `edit_captions`, `add_caption_emoji` | must | Built |
| Speaker colors | One color per person | Captions, By speaker; for all clips at once in the Clips studio, Style | `color_captions_by_speaker`, `set_clip_settings` | should | Built |
| Keep clear of faces, product, app buttons | Captions move when they would cover something | By itself: clear of the buttons of the apps, of faces, products and other words, on the line between two people, low in wide pictures. A height that somebody chose stays | `place_captions`; the same by itself | must | Built |
| Caption files in and out | SRT and VTT exchange | Read .srt and .vtt, write .srt and .vtt: whole lines of 42 letters at most, two at a time, shown before they are written | `export_video` with `captions` | should | Built |
| Burned in or separate file | Choose per export | In the picture, as a file, both or none |  | must | Built |
| Translate captions | Other languages | Captions menu, "Translate them": a copy of the timeline with captions in the other language. It says when its original has changed, and is renewed in its place | `translate_timeline` | should | Built |
| Glossary | Brand and product names always spelled right | Spellings in the brand kit | Used in captions, scripts and voices | must | Built |
| Censor and bleep | Hides swearing in text and sound | Script, Bleep: finds swear words, or bleeps the ones you mark, in sound and captions. One switch turns it off | `bleep_words`, `set_bleep` | should | Built |
| Find and replace | Fix one word everywhere | Ctrl+Shift+F lists every place in the whole project: titles, captions, hooks, scripts, texts for posts, chapters, names. Those left ticked are changed. After a new price or name on the product page it is offered by itself | `replace_words` | should | Built |
| Reading speed and line rules | Limits length, lines and time on screen | Checked before export, also spoken lines that have no caption | `check_video` | should | Built |
| Low-confidence words flagged | Shows which words to check | Marked in the script | `fix_words` | should | Built |

## Audio

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Clip volume, volume keyframes, fades | Basic levels | The line on the clip: pull it, set points with Alt and a click, pull points or the stretch between two. Corner handles; louder and quieter by key; Inspector | `set_audio`, `set_keyframes` | must | Built |
| Track mixer and buses | Console-style mixing | A mixer with a level per track and sound groups: Voice, Music, Effects and up to nine of your own, each with level, left and right, mute, solo, meter, even out, repair and equalizer | `set_track`, `add_sound_group`, `set_sound_group`, `remove_sound_group` | could | Built |
| Level and loudness meters | See peaks and LUFS | Meters under the picture; loudness of the whole video in the mixer | measured when asked | must | Built |
| Equalizer | Shapes tone | Three bands | `set_audio` | should | Built |
| Compressor, limiter, gate | Evens out level | "Even out" on a clip, limiter on the whole video | `set_audio` | must | Built |
| Noise removal, voice isolation | Cleans up speech | Inspector, Sound, Repair, Noise: a free slider. "Clean up the voice" is a simple filter, or a paid service | `set_audio`, clean-voice | must | Built |
| De-reverb, de-ess | Reduces room echo and harsh S sounds | Inspector, Sound, Repair, in this browser. Harsh S sounds go; of the echo mostly what rings on after words. The paid voice service removes more | `set_audio` | should | Partly |
| One-click studio voice | All the speech fixes at once | Inspector, Sound, Studio voice. Takes out steady noise only, and keeps loud and quiet passages in balance | `studio_voice` | should | Built |
| Auto ducking | Music drops under speech | Music drops under speech, amount per track | `set_track` | must | Built |
| Loudness normalization | Consistent playback level | -14 LUFS on export, and peaks under -1 dBTP, also after AAC or MP3 has packed them | Always | must | Built |
| Match levels between speakers | Two voices, one level | Level the volume of several clips. In a balanced mix a voice that comes later is as loud as the others by itself, and a file that takes the place of another as loud as that was | Asked for in words | should | Built |
| Fix sound in one ear | Plays a one-sided voice in both ears, or splits two mics apart | Left, right or both | `set_audio` | must | Built |
| Music library | Licensed tracks | Free built-in beds, music from the web that its makers let everybody use (Openverse, with licence and credit kept), or your own files. No paid catalogue. The search was never tried against the real service | Makes music; `search_stock` | should | Built |
| Retime music to fit | The track ends when the video ends | Menu of the music, Cut it to fit: whole bars, to the last frame or to a marker | `fit_music` | should | Built |
| Sound-effect library | Whoosh, click, pop | 31 built-in sounds, sorted by what they are for, and free sounds from the web. The built-in ones are computed; nobody has judged them by ear | `add_clip`, `search_stock` | should | Built |
| AI sound effects | Made from a description | Generate, Sound | sound-effect | should | Built |
| AI music | Made from a description | Generate, Music | music | should | Built |
| Ambience from the picture | Background sound for a shot | Inspector, Background sound, or the Sounds panel: eight places are free, from a quiet room to rain, the sea or a fire; your own files; or from words. As long as the shot, without a seam | `background_sound` looks at a frame and proposes three, `loop_sound` | could | Built |
| Record voiceover | Speak over the timeline | Audio panel, over the picture. The click at the start and the end is cut off, and all voices of an ad get one loudness |  | must | Built |
| Text to speech | Generated voice | Generate, Voice. Without a key a voice of this computer reads, for trying out: listen to those that are installed and choose one, or let it take one that knows the language of the words | voiceover, `get_voices` | must | Built |
| Voice cloning with consent | The brand's own voice | With a consent step and a record of it | clone-voice | should | Built |
| Voice conversion | Perform in one voice, hear another | "Say it in another voice" at a clip, or Generate, Voice. All clips of a recording in one request, so that it sounds the same at every cut | `remake_clip` | could | Built |
| Dubbing with lip sync | Other languages | Timeline menu, "Another language": translation, a voice for everybody, captions, and mouths if wanted, with one price. When its original changes, only what is new is translated and spoken again | `translate_timeline`, `correct_translation` | should | Built |
| Split voice, music, effects | Separates a mixed track | "Split voice, music and effects" at a clip, or Generate, Improve. Each part comes on a track of its own | `split_sound`, `lay_parts` | should | Built |
| Separate overlapping voices | Two people on one track | Name the people when splitting ("the host, the guest"). Whether a service keeps them apart when both talk is not known | `split_sound` | could | Partly |
| Fix a word by typing | Replaces a misread word in the same voice | Script: select words, "Say it differently". The voice is copied with a paid service, as loud as before and with the sound of the room. With their consent only | `respeak`, `match_mouth` | should | Built |
| Sync drift correction | Fixes long recordings that slip out of sync | Evened out while lining up by sound | `line_up_recordings` | should | Built |
| Automatic mix | Balances everything in one click | Mixer, Balance everything: listens to every sound and sets its volume, also from one passage of a recording to the next. Ducking, evening out, loudness. It hears whether anybody speaks in a film: wind and streets stay in the background, and music makes way for voices only | `balance_sound` | should | Built |
| Music under every clip | One quiet bed for a whole batch | Clips studio, Style, Music: built in, composed, your own or free from the web. It lies under the voice to the last frame, begins again where it is short, and is put under finished clips with one button | `set_clip_settings`, `hand_on_look` | should | Built |
| VST plug-ins | Third-party audio tools | Costly to host; the built-in chain covers speech and ads |  | - | Left out |
| Surround and spatial sound | 5.1, Atmos | Feeds play in stereo or mono |  | - | Left out |
| Dialogue replacement, foley | Film sound tools | Film post-production workflow |  | - | Left out |

## AI assist

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Chat agent on the timeline | Ask for an edit in words |  | The copilot, on every page. It edits many timelines in one go, waits for what is being made, and goes on after a reload | must | Built |
| Native, editable results | Agent output is ordinary clips |  | Same clips and commands as by hand | must | Built |
| Undo per agent turn | One step back for a whole request | One undo | One undo per reply, also after a reload | must | Built |
| Plan first, permission levels | See what will change before it does | Plan first switch; ask before edits | Shows the steps and waits | must | Built |
| Cost estimate and spending cap | Know the price before the click | Price before every paid step, also on each button behind which Claude writes; a monthly limit | Asks with the exact price | must | Built |
| Protect tracks from AI | Hands-off zones | Track menu | Protected tracks are refused | must | Built |
| Find the moments in a long video | An hour in, short clips out | Clips studio; or mark them yourself on the whole recording, also without any words | Claude reads the transcript; free rules without a key. A moment ends after the laugh, not before it | must | Built |
| Clips out of a finished cut | An episode cut from several cameras is the source, with its pictures, its sound and without what was cut out | Clips studio, Source, Finished cuts. It plays the recorder's sound with the cameras in step | `set_clip_settings` (`fromCut`), `build_clips` | should | Built |
| Find clips by prompt | "Every time she mentions price" | A box for what to look for | Same | should | Built |
| Ranking with reasons | Why this clip, and what is weak | Score and reasons on each moment, judged again when you move its start or end | Same | should | Built |
| Make a clip again | A changed moment or another style reaches the finished clip | "Make again" in the Clips studio. When somebody has worked on the clip it names what would be lost, and offers to make a new one beside it | `renew_clips`, `build_clips` | should | Built |
| Hook variations | Several openings for one video | Ads studio, Hooks | Writes, voices and builds them | must | Built |
| Cold open | Moves the best line to the front | "Teaser first" in the Clips studio | Same | must | Built |
| First cut from raw footage | An assembled draft | Media, First cut from these: the last good take of every line, in order, with other footage over it. From a script and storyboard: build the ads | `first_cut`, `build_ads` | must | Built |
| Match script to takes | Each script line finds its best take | Storyboard, "Find the takes": goes by the words that were spoken, and shows the other takes on each card | `find_takes` | should | Built |
| B-roll from the user's own footage | Covers talking with relevant shots | Suggested per line from names, tags and descriptions; a dropped folder is sorted into product, logo, films and music | Same | must | Built |
| AI-made B-roll | Fills in missing shots | Per line of the storyboard | text-to-video, image-to-video | should | Built |
| Variant matrix | Hooks x bodies x calls to action x shapes | Hooks, scripts, voices and shapes, then all at once. What is out of date is named and renewed in its place; what somebody has changed by hand is asked about first | `build_ads`, `renew_ads` | must | Built |
| Angle, brief and script writer | From product facts to scripts | Ads studio. Without a key: angles, hooks and scripts for this kind of shop, made of its own facts, reviews and dates, in British or American words, also for ads without a voice, whose words are read | Same, written by Claude | must | Built |
| Bring a finished script | Agencies and clients write in Word, Google Docs or a sheet | Script, "A script you have…": pasted with its table, or a Word, PDF, Excel or text file. Read into beats with voice, text on screen, picture and times, looked through first; several scripts and other openings at once | `add_script`, `add_hooks` after `read_document` | should | Built |
| Borrow a reference ad's structure | Its timing and beats, not its content | Script, "Built like an ad you have…": its beats with length, shots and words, to fill in or to write on. Without a key the roles are guessed, and it says so | `borrow_structure`, `keep_structure`; 20 ready structures | should | Built |
| Pattern interrupts | Something changes every few seconds | Rhythm check marks stretches where nothing changes | Same | should | Built |
| Titles, descriptions, hashtags | Post copy | Texts beside every video of a project, in one window: clips, ads, a whole episode and what was cut by hand, for every platform it is posted to, and show notes for podcast apps. A whole episode gets its chapters under the text, and other shapes of the same video take the same text | Same, or drafts from the video's own words for free | should | Built |
| Cover frame | Picks and titles a thumbnail | Inspector of a timeline, Cover: six moments to choose from, words on it, a picture beside the export | `find_covers`, `set_cover`, `look_at_cover` | should | Built |
| Eye-contact correction | Turns eyes to the camera |  |  | could | Not yet |
| Quality check before export | A second look for mistakes | Before export, by what the video is: an ad, a post, or a long conversation. Things to read that cannot be read, covered faces and products, sudden changes of loudness, sentences cut off, and most of it with a button that puts it right | `check_video`: Claude looks at the finished frames | must | Built |
| Claims and ad-policy check | Flags risky wording | Before export and while writing | Same | should | Built |
| Saved recipes | Reuse a whole editing setup | Templates keep the style recipe, the brand and the settings of the studios | `save_to_shelf` | should | Built |
| Match a reference video's style | Pace, captions, color | "Like another video": what was measured of it, and which of that to take over | `read_video_style`, `match_video_style` | could | Built |
| Batch operations | The same change over many clips | Select many, change once; combine as one undo | `edit_sequences` for many timelines at once | should | Built |
| Outside agents over MCP | Claude or ChatGPT can drive the editor | Settings, Other assistants: switch it on, copy one command | All tools of the copilot, for Claude Code, the Claude app and anything else that starts a local MCP server | should | Built |
| Own API keys and model choice | Pay providers directly | Settings, Keys; a default per job |  | must | Built |
| Checking the paid models before paying | Services rename settings and retire models at short notice | Settings, Models, "Compare now": all that could be sent for each model, with every setting, against what its service publishes today. Free, and nothing is started. A model that would be refused is no longer picked by itself, and the list of what does not fit can be handed to Claude Code | `check_models` | should | Built |
| Learn from ad results | Feeds performance numbers back | Ads, Results: drop the exported table, CSV or Excel. It says which opening won, how sure that is, and what to test next | `read_ad_results` | should | Built |
| Brand memory | Remembers preferences and corrections | Brand kit: tone, words, notes, and "What it has learned": rules out of your corrections, each one asked for first | `remember_for_brand`; read in every request | should | Built |

## Generative

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Text to video | A shot from a description | Generate, Video | text-to-video | should | Built |
| Image to video | Animates a product photo | Generate, or "Animate" on a picture | image-to-video | must | Built |
| Same product or person across shots | Reference images | Reference pictures | Same | should | Built |
| First and last frame control | Sets start and end | First and last frame | Same | should | Built |
| Extend a clip's end | A little extra footage | Menu of a clip, "Film on from its last picture". Offers footage that is there but not used first | `film_on` | could | Built |
| Image generation and editing | Stills and backgrounds | Generate, Picture; describe a change | text-to-image, edit-image | must | Built |
| Product scenes | The real product in a new setting | Ads studio, Pictures. Without a key "From my photos" gives each line the photo that fits it, a review as a card, and photos whose ground goes on to the edge of the frame | edit-image | must | Built |
| AI presenter | An avatar reads the script | Generate, Presenter. On the storyboard one person says one line or all of them; or somebody a service has ready | `say_on_camera`, avatar | should | Built |
| Own avatar with consent | Digital twin | A photo of you as the presenter, or as somebody who holds the product. Whoever is in a photo is asked about first, and the answer is noted with it. No trained twin | `make_person`, avatar | could | Partly |
| Lip sync to new audio | Mouth matches new words | On a clip with a new voice | lipsync | should | Built |
| Product in hand | A presenter holds the item | "With a person" at the product pictures, or New under Presenter: made up or from a photo, holding or using the product. Claude compares the picture with the real product and can have it put right | `make_person` | should | Built |
| Virtual try-on | Clothes on a model | The same window, "Wears it": clothes, glasses or jewellery from their photo, on somebody made up or on your own photo | `make_person` | could | Built |
| Change a filmed shot by prompt | Video-to-video edit | Restyle a video | edit-video | could | Built |
| Regenerate only the bad part | Fix seconds, not the whole shot | Clip menu, "Make the bad seconds again": a new shot between the last good picture before and the first one after | `remake_stretch` | should | Built |
| Camera move control | Push in, orbit, pan | Named camera moves in the request | Same | could | Built |
| Compare takes | Side by side, keep all | Takes, Side by side: two to four at once, played together, with their price; keep one | `compare_takes`, `keep_take` | should | Built |
| Upscale generated shots | 720p to 1080p or 4K | Sharpen | upscale-image, upscale-video | should | Built |
| Queue, retry, fair charging | Jobs survive a refresh; failures cost nothing | Queue, stop, retry; survives a reload. A result goes into its clip on whichever timeline that lies | Same | must | Built |
| Provenance record | Model, prompt, date, C2PA | Record of model, prompt and date per file, saved as text. Exported MP4, MOV, JPG and PNG say inside the file that AI was used, in the words of the IPTC. No C2PA signature, which needs a certificate |  | must | Built |
| Synthetic-person flag and disclosure | Marks AI performers and adds the notice | Flag on presenters; the notice is checked before export, in the language of the video. The sentences in other languages than English were not read by native speakers | Adds it | must | Built |

## Export and delivery

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| H.264 and HEVC | The standard files | H.264 and HEVC in MP4 at the level that phones and TV sets expect, VP9 in WebM |  | must | Built |
| Platform presets | Right size and rate per app | Ten platforms and a podcast episode. Each keeps what you changed on it, until you put it back |  | must | Built |
| Resolution, frame rate, bitrate | Manual control | All by hand |  | must | Built |
| Batch export | Many sequences at once | Several sequences in one go. One can be made next, and all that wait can be stopped together |  | must | Built |
| Every shape in one go | 9:16, 4:5, 1:1 and 16:9 together | Versions per shape, exported together |  | must | Built |
| Background export | Keep editing while it renders | Keep editing. It goes on at full speed in a hidden tab, and carries on after a reload, a crash or a stopped server | `manage_exports` | must | Built |
| Exported files | Find, copy and delete what was made | "Your exports": what is there and how much room it takes, delete one, the older ones or all, open the folder. A table of all of them with length, shape and post texts can be saved. Files that somebody else put there stay | `manage_exports`, which asks first | could | Built |
| File naming rules | brand_offer_hook02_body01_cta03_9x16_v1 | {hook}, {line}, {angle}, {script}, {shape} and more. No two files get the same name | `export_video` | must | Built |
| ProRes or DNx master | High-quality file for other tools | ProRes |  | could | Built |
| Transparent export | Overlays with alpha | ProRes 4444 or WebM |  | could | Built |
| Timeline interchange | XML, OTIO or EDL to Premiere or Resolve | Export, Another editing program: XML for Premiere and Resolve, FCPXML for Final Cut Pro, OpenTimelineIO and EDL, with a list of what does not come along. Never opened in one of these programs | `export_video` | should | Partly |
| Caption files | SRT, VTT | .srt and .vtt, also for several timelines at once, and for videos without captions in the picture |  | must | Built |
| Post to platforms | Direct publishing |  |  | should | Not yet |
| Scheduling | Post later |  |  | could | Not yet |
| Send to an ad account | Upload to Meta, TikTok, Google Ads | Export, For your ad account: finished ads go into a sheet that the account itself exported (CSV or Excel), as copies of an ad in it with their own names, texts, addresses and videos, paused at first. The person uploads the videos and imports the sheet there. Built from what the platforms say about their sheets, never tried with a real account. Sending them over directly needs a developer account | `open_account_sheet` | should | Partly |
| Save a still | Cover image or packshot | Camera button, Shift+H, or Export | `keep_still` | should | Built |
| Pre-flight check | Length, size, safe zone, loudness, license, disclosure | Length, size, safe zones, loudness, claims, rights, notices, by the platform it is exported for | `check_video` | must | Built |
| GIF or WebP | Short loops | GIF |  | could | Built |
| Audio only, separate stems | Voice, music and effects apart | Sound as WAV or MP3; a podcast episode at the loudness its apps ask for, with title, show, number, cover and chapters in the file; voice, music and effects as files of their own | `export_video` | could | Built |
| Review link | Share for comments | Export window, "Show it to someone": one HTML file with the video in it, to send or put anywhere. Nothing is uploaded | `make_page` | should | Built |
| HDR, IMF, cinema packages | Broadcast and film delivery | Clips and ads never need it |  | - | Left out |
| Export a range | In to out only | In to out |  | should | Built |

## Project and workflow

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Autosave, crash recovery | Never lose work | Every change; a copy every few minutes |  | must | Built |
| Named versions | Save, compare, restore | Name one, add a note, look at it, bring it back or open it as a copy | `save_version`, `get_versions` | should | Built |
| Project templates | Start from a prepared project | Save any project as a template, with its media or with empty places | `save_to_shelf` | should | Built |
| Linked variants | Change the body once; every hook version updates | "Update the others": the other ads take over everything after the opening and keep their own | `update_versions` | should | Built |
| Comments and approval | Client feedback on a frame | On that page: notes on a moment or a place in the picture, and approval. The file or text that comes back is dropped into the project, and its notes lie on the timeline | `read_notes`, `add_note`, `set_note` | should | Built |
| Two people editing at once | Live co-editing | One project in two windows of one person goes together: what is done in one arrives in the other. Two people on two computers do not |  | could | Not yet |
| Roles and permissions | Viewer, editor, admin |  |  | could | Not yet |
| Client workspaces | Keeps brands apart | A client has a kit, products, pieces, rules and projects of their own. Nothing of one is shown to another, or to Claude in their projects | `get_shelf`, `use_from_shelf` | should | Built |
| Works on local files | No upload needed to start | Nothing is uploaded |  | should | Built |
| Archive, collect files | Packs a project for storage | "Save as one file": timelines, named versions and all media, linked files too, in one .cutroom file, with or without the working copies. Opens on the start page of any computer. It is a TAR archive that other programs can unpack |  | could | Built |
| Panel layouts | Arrange the workspace | Four ready ones and your own, Alt+Shift+1 to 9 | `show` | should | Built |
| Open other editors' projects | Start from a Premiere or Resolve timeline | Drop or import XML, FCPXML, OTIO or EDL. A window says first what is in it, what gets lost, and what somebody changed in a timeline that comes back. Never tried with a file that one of these programs wrote | `open_timeline_file` | could | Partly |
| Smooth playback | Real time with captions and effects on | Smooth copies, a lower preview quality, and heavy sections that are drawn ahead. Not measured on a real graphics card |  | must | Built |
| Loop and full-screen playback | Replays a range, hides the interface | Loop, full screen |  | should | Built |
| Credits and cost ledger | What was spent, and on what | Spending page |  | must | Built |
| Plug-in and script access | Automate from outside |  |  | could | Not yet |
| Phone version | Edit or capture on mobile |  |  | could | Not yet |
| Alerts for long jobs | Know when it is done | A system notification when the window is not in front. Settings, This computer |  | should | Built |
| Clear data terms | Who owns it, and no training on it | Keys and files stay on the computer; each request says who gets it |  | must | Built |
| Record of AI actions | Who or what changed this | Every step with who did it and when, to read or to save as text. AI-made files carry their record | `get_steps` | should | Built |

## Shortcuts

| Feature | What it does | By hand | With AI | Need | State |
| - | - | - | - | - | - |
| Premiere-style defaults | Muscle memory carries over | Same letters where they exist |  | must | Built |
| Switchable presets | Premiere, Resolve, Final Cut, CapCut | Settings, Keyboard: standard, Premiere, Resolve, Final Cut, CapCut. Taken from published lists; a few keys could not be confirmed. The search knows the names those programs use |  | should | Built |
| Custom keys | Remap anything | Settings, Keyboard: any key for any function, with export and import |  | should | Built |
| J, K, L playback | Shuttle in steps of speed | J, K, L |  | must | Built |
| Command palette | Type to run any command | Ctrl+K in the editor and the studios: functions, files, clips, times, everyday words for them ("blur the background"), and the AI for the rest |  | should | Built |
| Modifier drag | Alt to copy, Ctrl to ripple | Alt copies, Ctrl or Cmd ripples |  | should | Built |
| On-screen key guide | Press ? to see the keys | Press ?; "How to use it" at the top is the whole guide and opens at the part that fits | `where_is` tells where something stands on the screen | should | Built |
| Macros | Several commands on one key | Shift+D does the last thing again on other clips. "Make a macro" in the history keeps several steps, Alt+1 to 9 | `repeat_edits`, `save_macro` | could | Built |
| Voice commands | "Cut the pause before this" | Microphone in the copilot's field, or Ctrl+Shift+Space: said, then sent at once or written down to be read first | The copilot does what was said. Written down by a free model in the browser | could | Built |

# 01 - Feature inventory for an AI-driven editor (clips and ads)

Researched December 22, 2026. Two jobs are in scope: turning long video into short **clips**, and making performance **ads**.

## In short

- **Current versions.** Adobe Premiere is at 27.0 (November 2026). DaVinci Resolve is at 21.2.2 (December 2026).
- **An agent on the timeline is no longer rare.** Premiere has one built in. Resolve Studio lets outside agents such as Claude edit through its own MCP server. CapCut, Descript, OpusClip and Riverside have agents too.
- **The openings are around the agent.** Eight features rated High for both jobs turned up in neither Premiere nor Resolve: hook variations, cold opens, cut-downs to a target length, captions that avoid faces and app buttons, a glossary that keeps names spelled right, pattern interrupts, a quality check on the finished video, and a pre-flight check before export.
- **Money is the complaint I saw most.** People report credits spent on failed output, charges after cancelling, and a paywall at export. Premiere's assistant gives no price before it runs, and one user reported 2,699 credits gone in two sessions.
- **Adobe's credits run out fast.** A single-app Premiere plan bought since June 2025 includes 25 generative credits a month. Generative Extend costs 100 credits per second at 1080p and 24 fps, so a month's credits cover about a quarter of a second.
- **Finding clips is becoming free.** TikTok's Smart Split does it at no cost for creators with 1,000 or more followers, up to 150 minutes a month. A clip finder alone will not carry the product. Strong openings, framing, captions and manual control can.
- **Rights now affect export.** New York requires a notice when an ad uses a synthetic performer. Meta's current terms, as quoted in a third-party guide, bar using its AI ad output outside Meta. CapCut's Commercial Sounds are cleared only for CapCut, TikTok and TikTok for Business.
- **Priorities.** The table has 345 rows: 131 P0, 146 P1, 55 P2 and 13 skipped. If time is short, build the 78 P0 rows rated High for both jobs first.

### Versions checked

| Product | Version | Date | Notes |
|---|---|---|---|
| Adobe Premiere | 27.0 | November 2026 | On [Adobe's release notes](https://helpx.adobe.com/premiere/desktop/whats-new/release-notes.html). [TechSpot](https://www.techspot.com/downloads/6046-adobe-premiere-pro-creative-cloud.html) lists 27.0.1, which I did not find on Adobe's page: unverified. Posts on [Adobe's beta forum](https://community.adobe.com/premiere-beta-731) mention 27.1 test builds, not a release. |
| DaVinci Resolve | 21.2.2 | Reported December 14, 2026 | [Newsshooter](https://www.newsshooter.com/2026/12/14/blackmagic-design-davinci-resolve-21-2-2/). The Studio edition costs $295 once, and many of the AI tools need it. |
| OpusClip | 4.0 | November 2, 2026 | [Secondary sources](https://aifind.info/news/opusclip-4-0-auto-edit-launch-2026) only. |
| CapCut desktop | Unverified | | Its chat editor, Edit Pilot, was announced in September 2026. Sources conflict on dates and availability. |

The other tools are web services, and I found no public version numbers for them.

### Limits of this research

- **I read pages through search summaries, not directly.** This session's network settings blocked the pages I tried to open (helpx.adobe.com and www.blackmagicdesign.com). Allow those hosts if you want the Adobe and Blackmagic facts checked at the source.
- **Some cells rest on what I already knew.** 267 of the 1,035 product cells carry a dagger (†): long-standing features I did not re-check today. A recent release may have changed them.
- **Editor forums are under-represented.** Reddit could not be searched at all.
- **Review sites show patterns, not rates.** Some reviews come from competing products, and I say so where it matters.
- **CapCut is the least certain column.** Its own marketing pages and third-party reviews disagree in places.

## 1. Feature table

**How to read the Premiere, Resolve and CapCut-class columns**

| Mark | Meaning |
|---|---|
| Yes | Confirmed in a source found during this research, often the vendor's own page |
| † | Long-standing feature, from product knowledge, not re-checked today |
| Studio | Only in the paid edition of Resolve |
| Partial | Exists with the limit shown |
| None found | I found no evidence of it. That is not proof it is missing |
| Unverified | No clear evidence, or sources conflict |

"CapCut-class" covers CapCut, Descript, OpusClip, Captions, Submagic, Riverside, VEED and the ad tools. The tool is named when it matters.

**Priority:** P0 must have at launch, P1 soon after, P2 later, SKIP with the reason.

**Agent column:** names in `code` are editing commands that exist in `packages/core/src/commands`. "(planned)" means a server job or route described in `packages/core/src/api.ts`, which was not built yet. "(new)" means I found it in neither place. All checked 16:06 UTC on December 22, 2026. One rule sits behind the whole column: people and the agent use the same commands, in real units, with one undo step per request.

### Rows by group

| Group | Rows | P0 | P1 | P2 | SKIP |
|---|---|---|---|---|---|
| Media and ingest | 30 | 15 | 10 | 2 | 3 |
| Timeline editing | 38 | 19 | 16 | 3 | 0 |
| Trimming | 17 | 9 | 4 | 4 | 0 |
| Speed and time | 10 | 2 | 7 | 1 | 0 |
| Transform and layout | 18 | 10 | 6 | 2 | 0 |
| Compositing, masks and keying | 18 | 2 | 9 | 4 | 3 |
| Color | 18 | 3 | 8 | 5 | 2 |
| Effects | 16 | 4 | 8 | 3 | 1 |
| Transitions | 8 | 3 | 3 | 2 | 0 |
| Titles and graphics | 23 | 9 | 9 | 5 | 0 |
| Captions | 17 | 10 | 7 | 0 | 0 |
| Audio | 31 | 9 | 15 | 4 | 3 |
| AI assist | 31 | 15 | 14 | 2 | 0 |
| Generative | 20 | 6 | 9 | 5 | 0 |
| Export and delivery | 21 | 9 | 6 | 5 | 1 |
| Project and workflow | 20 | 4 | 10 | 6 | 0 |
| Shortcuts | 9 | 2 | 5 | 2 | 0 |
| **Total** | **345** | **131** | **146** | **55** | **13** |

### 1.1 Media and ingest

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **File import** | Bring in video, audio and images by picker or drag and drop | Yes† | Yes† | Yes† | High | High | No command needed: on arrival it runs probe, proxy, waveform, transcript and shot-cut jobs | P0 |
| **Folder import** | Whole folders arrive with their structure kept as bins | Yes† | Yes† | Unverified | High | High | Upload keeps the folder path and makes matching bins (planned); then suggest names and roles for approval | P0 |
| **Wide codec support, including variable-frame-rate phone video** | Accepts what phones, screen recorders and cameras produce | Yes† | Yes | Yes† | High | High | Probe the file, conform to a constant frame rate, tell the user what was converted | P0 |
| **Camera RAW and log** | Decodes BRAW, ProRes RAW, ARRI and similar | Yes | Yes | Unverified | Low | Low | Detect from metadata and suggest a conversion | P2 |
| **Stills with transparency, SVG, layered files** | Logos, cut-outs, packaging art | Yes† | Yes† | Yes† | Med | High | Detect alpha, tag as logo or cut-out, warn if too small for the canvas | P0 (PNG, WebP, SVG); P2 (PSD) |
| **Import from a link** | Paste a YouTube, Drive or podcast link | None found | None found | Yes (OpusClip) | High | Med | Import by web address (planned); ask the user to confirm they have the rights first | P1 |
| **Product page import** | Reads name, price, images, claims and reviews from a store page | None found | None found | Yes (Pippit, Creatify) | Low | High | Fetch the page, extract facts with the source sentence attached, user confirms, then `set_product` | P0 |
| **Brand and product library across projects** | Reuse logos, packshots, music | Yes (CC Libraries) | Yes† (power bins) | Yes (CapCut Teams) | Med | High | Search the library before generating or asking for anything | P1 |
| **Proxy media** | Light copies for smooth scrubbing | Yes | Yes | Yes† | High | High | Made automatically at import | P0 |
| **Export from originals** | Swaps proxies for full quality at render | Yes | Yes† | Unverified | High | High | Exporter always resolves originals; stops with a clear message if one is offline | P0 |
| **Bins and folders** | Organize media | Yes | Yes | Partial (simple folders) | Med | High | Propose bins by role, then `create_bin` and `set_asset` once approved | P0 |
| **Smart bins, saved searches** | Folders that fill themselves by rule | Yes† | Yes | Unverified | Med | Med | Turn a plain-language filter into a saved rule | P1 |
| **Metadata, color labels, ratings** | Sort and filter takes | Yes | Yes† | None found | Med | Med | `set_asset` with a description, tags and role | P1 |
| **Automatic transcription with word times** | Text for every spoken file | Yes | Studio | Yes | High | High | `transcribe` (planned) at import; every text-based command reads from it | P0 |
| **Speaker identification** | Labels who is talking | Yes | Studio | Yes† (Descript) | High | Low | Group voices, ask the user to name each one once | P0 |
| **Search footage by content** | Find "hands opening the box" or a spoken phrase | Yes (on-device; visual search in English only) | Studio (IntelliSearch) | Yes (CapCut) | High | High | `search_media` (new) over transcripts and shot descriptions | P1 |
| **People bins** | Groups footage by face | None found | Studio | Yes (CapCut search) | Med | Low | Group faces locally, user names them | P2 |
| **Shot detection** | Splits a long file at its existing cuts | Yes | Yes | Yes† (CapCut) | High | Med | Scene analysis (planned) stores cut times at import; use them as safe edit points | P0 |
| **Slate reading** | Reads clapperboards | Yes (assistant) | Studio (Slate ID) | None found | Low | Low | Not planned | SKIP: film-set workflow; clip and ad footage is rarely slated |
| **Relink missing media** | Repairs moved or renamed files | Yes | Yes† | Yes† | Med | Med | Match by name, length and hash; ask only when unsure | P1 |
| **Waveforms, thumbnails, hover scrub** | See sound and picture at a glance | Yes | Yes† | Yes† | High | High | Agent reads the same peaks and thumbnails to judge a cut | P0 |
| **Sync separate sound to picture** | Lines up a lapel mic or second camera by waveform | Yes | Yes | Partial (manual) | High | Low | `sync_clips` (new) by audio match, reports its confidence | P1 |
| **Source viewer with in and out, subclips** | Pick the good part before it reaches the timeline | Yes | Yes† | Partial | High | Med | `add_clip` already takes a from and to range in source seconds | P0 |
| **Stock library** | Footage, music, images | Yes (Adobe Stock) | None found | Yes | Med | High | Stock search over Pexels and Pixabay (planned), by the beat's visual description; show three options | P1 |
| **Record camera, screen, voice** | Capture inside the app | Partial (voice only) | Partial (voice only) | Yes† | Med | Med | Open the recorder with the script as a teleprompter | P1 |
| **Remote multi-guest recording** | Studio-quality remote interviews | None found | None found | Yes (Riverside) | Med | Low | Not planned | SKIP: a separate product; import its files instead |
| **Take scoring, duplicate detection** | Ranks takes and flags near-identical ones | Unverified | None found | Partial (CapCut Auto-Edit scores quality) | Med | High | Score focus, shake, loudness and fluency; group takes of the same line | P1 |
| **Live capture, tape, tethering** | Ingest from hardware | Yes† | Yes | None found | Low | Low | Not planned | SKIP: these workflows start from files |
| **License and rights field per asset** | Records source, license, allowed destinations, expiry | Partial | None found | Partial (CapCut labels) | Med | High | New fields on each asset, filled in for stock and generated media; warn when a destination is not covered | P0 |
| **Auto-tag shots by role** | Product, demo, talking head, B-roll, testimonial | Yes (assistant labels) | Partial | Unverified | Med | High | Vision pass, then `set_asset` with role and description; the ad builder picks shots from these | P0 |

### 1.2 Timeline editing

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Multitrack timeline** | Stack picture, text and sound | Yes | Yes | Yes | High | High | Agent and buttons read and write the same tracks and clips | P0 |
| **Insert and overwrite** | Push later clips along, or replace what is there | Yes | Yes | Partial | Med | Med | `add_clip` with an insert or overwrite mode | P0 |
| **Replace, fit to fill, place on top, append** | Named drop modes | Partial | Yes | Partial | Med | High | `add_clip` in append mode, `replace_media`, then `set_speed` to fit | P1 |
| **Lift and extract** | Remove a range, leaving or closing the gap | Yes | Yes† | None found | Med | Med | `delete_ranges` closes the gap; a lift option leaves it open | P1 |
| **Split** | Cut at the playhead | Yes | Yes† | Yes | High | High | `split_clip` at exact frames | P0 |
| **Ripple delete, close gap** | Remove and close up | Yes | Yes | Yes† | High | High | `delete_clips` with ripple, `close_gaps` | P0 |
| **Snapping** | Edges stick to cuts, markers and playhead | Yes | Yes† | Yes† | High | High | Not needed: the agent passes exact frames | P0 |
| **Linked picture and sound** | Move, trim and split together; unlink when needed | Yes | Yes† | Yes† | Med | Med | `link_clips`, `detach_audio` | P0 |
| **Source patching, track targeting** | Choose which tracks receive an edit | Yes | Yes | None found | Low | Low | Agent names the track directly | P2 |
| **Track lock, mute, solo, hide, sync lock** | Protect or isolate tracks | Yes | Yes† | Partial | Med | Med | `set_track`; a locked track refuses agent edits and says why | P0 |
| **Magnetic main track** | Main story track never has gaps | None found | Partial (Cut page) | Yes† | High | High | On or off per sequence; keeps agent cuts gap-free | P1 |
| **Nests, compound clips** | Fold many clips into one | Yes | Yes | Yes | Med | High | `nest_clips` | P1 |
| **Several sequences per project** | Many cuts from the same media | Yes | Yes | Unverified | High | High | `create_sequence`, `duplicate_sequence`; one per clip or variant | P0 |
| **Markers** | Notes, beats and chapters on the ruler | Yes | Yes† | Yes (beat markers) | High | Med | `add_marker` for beats, hooks and to-dos | P0 |
| **Enable or disable a clip** | Keep it but hide it | Yes | Yes† | Yes† | Med | Med | `set_clip` with enabled off, instead of deleting, when unsure | P1 |
| **Copy and paste attributes** | Give one clip's look to others | Yes | Yes† | Yes† | High | High | `paste_attributes` with a list of which ones | P0 |
| **Cut, copy and paste clips** | Within a sequence or into another one | Yes | Yes† | Yes† | High | High | `duplicate_clips`; `paste_clips` is for people only | P0 |
| **Select many clips** | Drag a box, or take everything to the right | Yes | Yes† | Yes† | High | High | Works on the user's selection when there is one, otherwise names the clips it chose | P0 |
| **Match frame** | Jumps from a clip to the same frame of its source | Yes | Yes | None found | Med | Med | Not needed: each clip already knows its source time | P1 |
| **Replace media, keep effects** | Swap the shot; keep timing and motion | Yes† | Yes† | Yes† | Med | High | `replace_media` | P0 |
| **Adjustment layer** | One effect over many clips | Yes | Yes | Yes† | Med | Med | `add_adjustment` over a time range | P1 |
| **Take selector** | Several alternates stacked in one slot | None found | Yes† | None found | Med | High | Keep several takes per slot; `cycle_take` (new) previews each one in context | P1 |
| **J and L cuts** | Sound leads or trails the picture | Yes† | Yes† | Partial | Med | Med | `detach_audio`, then `trim_clip` on one side | P0 |
| **Text-based editing** | Delete words and the video follows | Yes | Studio | Yes (Descript, CapCut) | High | High | `cut_words`, using word numbers from the transcript | P0 |
| **Paper edit** | Build a cut from chosen transcript lines | Yes (26.5) | Studio (IntelliScript) | Yes† (Descript) | High | Med | `add_clip` in append mode, one call per chosen line | P1 |
| **Sequence index** | Searchable list of every edit | Yes (26.2) | Yes† | None found | Low | Low | Agent already reads the timeline as a list | P2 |
| **Storyboard or beat view** | The ad as cards: hook, problem, demo, proof, offer | Partial† | Unverified | None found | Low | High | `edit_beats` reorders the script; the cut should follow | P1 |
| **Undo, redo, history panel** | Step back through everything | Yes | Yes† | Yes† | High | High | Each agent turn is one named step | P0 |
| **Multicam sync** | Groups angles by sound or timecode | Yes | Yes | Unverified (sources conflict) | High | Low | `create_multicam` (new) by audio; lists any angle it could not place | P1 |
| **Angle viewer, live switching** | Cut between cameras while playing | Yes | Yes | Unverified (sources conflict) | Med | Low | Agent proposes switches, the user overrides with number keys | P2 |
| **AI speaker switching** | Cuts to whoever is talking | None found (open requests) | Yes (SmartSwitch; Studio†) | Yes (Descript) | High | Low | Speaker turns, a minimum shot length and some reaction shots | P1 |
| **Beat detection** | Marks music beats for cutting | None found on desktop (iPhone app has it) | Studio (one source) | Yes (CapCut) | High | High | Beat analysis (planned), then `snap_cuts_to_beat`, moving each cut only a little | P1 |
| **Grouping** | Treat several clips as one | Yes | Yes† | Yes† | Low | Med | `link_clips` in group mode | P1 |
| **Gap, black and flash-frame check** | Finds accidental holes and slivers of 1 to 3 frames | Partial | Partial | None found | Med | High | `check_timeline` (new) after every agent edit, each finding with a one-click fix | P0 |
| **Timeline compare** | Shows what changed between two versions | Unverified | Yes (21) | None found | Med | High | Compare by clip id: added, removed, moved, retimed | P1 |
| **Duplicate by modifier drag** | Copy while moving | Yes† | Yes† | Yes† | Med | Med | `duplicate_clips` | P1 |
| **Zoom and navigation** | Fit timeline, zoom to cursor, jump between cuts | Yes | Yes† | Yes† | High | High | Scrolls the user to whatever the agent just changed | P0 |
| **Mixed frame rates and sizes** | 24, 25, 30 and 60 fps media play correctly together | Yes† | Yes† | Yes† | High | High | Conform to the sequence rate; warn when motion will judder | P0 |

### 1.3 Trimming

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Drag edges to trim** | Shorten or extend a clip | Yes | Yes | Yes | High | High | `trim_clip` to a time | P0 |
| **Ripple trim** | Later clips follow the trim | Yes | Yes | Yes† | High | High | `trim_clip` with ripple | P0 |
| **Rolling edit** | Moves the cut; total length stays fixed | Yes | Yes | None found | Med | Med | `roll_edit` | P1 |
| **Slip** | Changes which part shows; position stays fixed | Yes | Yes | Unverified | Med | High | `slip_clip`, for example to land an action on a beat | P1 |
| **Slide** | Moves a clip between its neighbors | Yes | Yes | None found | Low | Low | `slide_clip` | P2 |
| **Trim to playhead (Q and W)** | Cuts to the playhead and closes up | Yes | Yes† | Yes† | High | High | Same as `trim_clip` with ripple | P0 |
| **Extend edit to playhead** | Stretches the selected edge to the playhead | Yes | Yes† | None found | Med | Med | `trim_clip` without ripple | P1 |
| **J, K, L trimming** | Trim live while playing | Yes† | Yes | None found | Low | Low | Hands-on only; no agent use | P2 |
| **Two-up trim view** | Shows both sides of the cut | Yes (Trim mode) | Yes | None found | Low | Med | Agent looks at both frames before it moves a cut | P2 |
| **Frame nudge, typed trim** | Exact moves by key or number | Yes | Yes† | Partial | Med | Med | Every time accepts frames or seconds | P0 |
| **Silence removal** | Cuts pauses over a set length | Yes (less consistent since 26.2, per Adobe) | Yes (IntelliCut is Studio) | Yes (CapCut, Descript, Submagic) | High | Med | `tighten_speech`; prefer measured silence over transcript gaps | P0 |
| **Filler-word removal** | Cuts "um" and "uh" | Yes ("uh" and "umm" only) | Partial | Yes (CapCut Pro, Descript, Submagic) | High | Med | `tighten_speech` with fillers on; show the list first and skip words that carry meaning | P0 |
| **Repeats and bad takes** | Keeps the best of several attempts | None found | Studio (IntelliScript, needs a script) | Yes (Descript, Submagic) | High | High | Group near-identical lines, keep the most fluent, park the rest as alternates | P1 |
| **Pacing control** | One setting for how tight the cut is | Partial (minimum pause) | Partial (threshold, head, tail) | Partial (Descript word gaps) | High | High | `tighten_speech`: longest pause and breath kept; tight for ads, looser for stories | P0 |
| **Sentence-safe cuts** | Never starts or ends mid-word or mid-thought | Partial | Partial | Partial (a common complaint) | High | High | Snap to word edges plus about 100 ms, then check the clip makes sense on its own | P0 |
| **Hide jump cuts** | Smooths a cut inside one shot | Yes (Morph Cut) | Yes (Smooth Cut) | Unverified | Med | Med | Prefer a punch-in or B-roll over the cut; morph last | P2 |
| **Cut down to a target length** | 60 s master to 30, 15 and 6 s | None found (beta FAQ: "not available yet") | None found | Partial | High | High | `duplicate_sequence`, then `cut_words` on the least important sentences; keep hook and call to action | P0 |

### 1.4 Speed and time

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Constant speed** | Faster or slower | Yes | Yes | Yes | Med | High | `set_speed` | P0 |
| **Reverse** | Plays backwards | Yes† | Yes† | Yes† | Low | Med | `set_speed` with reverse | P1 |
| **Freeze frame** | Holds one frame | Yes† | Yes† | Yes† | Med | High | `freeze_frame` for labels and price reveals | P1 |
| **Speed ramps** | Speed changes inside a clip | Yes | Yes | Yes | Med | High | `set_speed` with a ramp | P1 |
| **Ramp presets** | Named curves such as montage or hero | None found | None found | Yes (CapCut) | Med | High | Pick a preset, line its slow part up with the action | P1 |
| **Rate stretch** | Drag the edge to change speed | Yes | Yes† | Yes† | Med | Med | `set_speed`, keeping the same footage | P1 |
| **Smooth slow motion** | Invents in-between frames | Yes (Optical Flow) | Studio (Speed Warp) | Yes (CapCut) | Low | Med | Offer only when the source frame rate is too low; test one second first | P2 |
| **Keep pitch** | Voices stay natural when retimed | Yes† | Yes† | Yes† | Med | Med | On by default for speech | P0 |
| **Fit to duration** | Retimes a clip to fill a slot | Partial | Yes (fit to fill) | None found | Med | High | `set_speed` at the rate that fits; ask before going past 1.25x on a face | P1 |
| **Gentle speech speed-up** | About 1.03x to 1.12x on talking heads | Partial (manual) | Partial (manual) | Unverified | Med | Med | Apply after silence cuts; captions retime with it | P1 |

### 1.5 Transform and layout

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Position, scale, rotation, anchor** | Basic framing | Yes† | Yes† | Yes | High | High | `set_clip` in canvas fractions | P0 |
| **Crop** | Trims picture edges | Yes† | Yes† | Yes† | High | High | `set_clip` with crop | P0 |
| **Aspect presets** | 9:16, 4:5, 1:1, 16:9 | Yes† | Yes† | Yes | High | High | `set_sequence`, or `duplicate_sequence` into another shape | P0 |
| **Auto reframe** | Follows the subject into a new shape | Yes | Studio (Smart Reframe) | Yes | High | High | `auto_reframe`; the result is ordinary keyframes the user can drag | P0 |
| **Active-speaker framing** | Crops to whoever is talking; stacks when two talk | None found | Partial | Yes (OpusClip) | High | Low | Match each speaker label to a face, then `auto_reframe` per speaker turn | P0 |
| **Split, stack, picture-in-picture** | Two or more pictures at once | Partial (manual) | Yes† | Yes (OpusClip) | High | Med | `build_clips` can already split two faces; other layouts need `set_layout` (new) with named slots | P0 |
| **Screen plus face** | Demo on top, presenter below | Partial (manual) | Partial (manual) | Yes (OpusClip) | High | Low | Detect the face box and the screen area, fill two slots | P1 |
| **Blurred or colored fill** | Fills the space around wide footage | Partial (manual) | Partial (manual) | Yes† | High | Med | `set_clip` with a backdrop | P0 |
| **Platform safe-zone overlay** | Shows where app buttons cover the picture | Partial (generic guides) | Partial (generic guides) | Unverified | High | High | `set_sequence` stores the placement; layout and captions should read its safe zone | P0 |
| **Guides, alignment, canvas snapping** | Line things up | Yes† | Yes† | Partial | Med | High | Agent places on the same grid | P1 |
| **Keyframed motion** | Animate any transform | Yes | Yes | Yes | High | High | `set_keyframes` with named easing | P0 |
| **Automatic punch-ins** | Small zoom on emphasis | None found | Partial (manual) | Yes (Submagic) | High | Med | `punch_ins`, starting at sentence starts | P0 |
| **Slow zoom on stills** | Keeps product photos moving | Partial (manual) | Yes† (Dynamic Zoom) | Yes† | Med | High | `set_motion` with a camera preset; direction follows the product | P1 |
| **Stabilize** | Removes shake | Yes (Warp Stabilizer) | Yes | Yes | Med | Med | Suggest when the shake score is high | P1 |
| **Lens correction** | Straightens wide-angle bend | Yes | Yes† | None found | Low | Low | Suggest from camera metadata | P2 |
| **Linked multi-format versions** | One edit in four shapes; changes carry over | Partial | Partial (manual) | Partial | High | High | `duplicate_sequence` into each shape, then `auto_reframe`; carry later cuts across once linking exists | P1 |
| **Flip, mirror** | Reverses the picture | Yes† | Yes† | Yes† | Med | Med | `set_clip`; warn if it would mirror text or a logo | P1 |
| **Corner pin** | Maps a picture onto a surface | Yes | Yes† | None found | Low | Med | Put a screen recording on a filmed phone, with tracked corners | P2 |

### 1.6 Compositing, masks and keying

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Opacity, blend modes** | Mix layers | Yes† | Yes† | Yes | Med | Med | `set_clip` | P0 |
| **Shape masks with feather** | Show part of a picture | Yes | Yes | Yes | Med | Med | `set_clip` with a mask | P1 |
| **Pen mask** | Hand-drawn mask | Yes | Yes† | Unverified | Low | Med | Agent uses object selection instead | P2 |
| **Mask tracking** | The mask follows the subject | Yes | Yes | Yes (CapCut) | Med | Med | Track, show confidence, add keyframes where it is weak | P1 |
| **AI object mask** | Click a subject to cut it out | Yes (26.0) | Studio (Magic Mask 2) | Yes (people) | Med | High | Select by description, show the mask for approval | P1 |
| **Video background removal** | No green screen needed | Partial (Object Mask) | Studio | Yes (CapCut) | Med | High | `remove-video-background` (planned); separate matte file, original kept underneath | P1 |
| **Product image background removal** | Clean cut-out from a photo | Partial† (via Photoshop) | Partial (Magic Mask, Studio) | Yes† | Low | High | `remove-background` (planned); keep the real product pixels, check edges and label | P0 |
| **Chroma key** | Green screen | Yes (Ultra Key) | Yes† | Yes (CapCut) | Med | High | `set_clip` with a key; sample the background color, set spill, show before and after | P1 |
| **Track matte, luma matte** | One layer masks another | Yes | Yes† | None found | Low | Low | Text filled with video | P2 |
| **Motion tracking** | Pins a label or sticker to a moving thing | Partial | Studio (IntelliTrack) | Yes (CapCut) | Med | High | Track a box, write keyframes, attach the label | P1 |
| **Object removal** | Erases a thing from a shot | Yes (beta) | Studio | Yes (CapCut) | Low | Med | Mark the object, state the cost, run, compare | P2 |
| **Text behind the subject** | Headline between person and background | Partial (via mask) | Partial (via mask) | Yes† | Med | Med | Duplicate the clip, cut out the subject, put the text between | P1 |
| **Extend the frame** | Paints beyond the edges to fit a new shape | None found | Studio† (Set Extender) | Unverified | Med | High | Extend product stills to 9:16; leave product pixels untouched | P1 |
| **Depth blur, rack focus** | Fakes lens focus | None found | Studio (CineFocus) | None found | Low | Low | Not planned | SKIP: cinema finishing with little effect on clips or ads |
| **Relighting** | Adds light after the shoot | None found | Studio (Relight) | Yes† | Low | Low | Not planned | SKIP: narrow use and heavy compute |
| **Node compositing, 3D scenes** | Full visual-effects workspace | Partial (After Effects) | Yes (Fusion) | None found | Low | Low | Not planned | SKIP: a different product; import finished shots with alpha |
| **Cut-out shadow, outline, glow** | Makes a cut-out sit in the scene | Yes† | Yes† | Yes† | Med | High | `set_clip` with shadow and stroke; a soft contact shadow by default for products | P1 |
| **Screen or product replacement** | Swaps what is on a phone screen or label | Partial (After Effects) | Partial (Fusion) | Partial | Low | Med | Corner pin for screens; generated edit for products, checked against the reference photo | P2 |

### 1.7 Color

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Basic correction** | Exposure, contrast, temperature, tint, saturation | Yes | Yes | Yes | Med | Med | `set_color` with stops and plain values | P0 |
| **Auto color** | One-click balance | Yes† | Yes | Yes† | Med | Med | Measure the frame, set values, leave the sliders editable | P1 |
| **Color wheels** | Lift, gamma, gain | Yes | Yes | Yes | Low | Med | `set_color` wheels | P1 |
| **Curves** | Tone and per-channel curves | Yes | Yes | Yes | Low | Med | `set_color` curve points | P1 |
| **One-color adjustment (HSL)** | Change only the greens, or the brand red | Yes (HSL Secondary) | Yes | Yes | Low | Med | Pick the hue from a sampled pixel | P2 |
| **Shaped color windows** | Corrects one area | Partial (masks) | Yes | Partial (masks) | Low | Low | Combine a color change with a mask | P2 |
| **LUT import** | Loads a .cube look | Yes | Yes | Unverified | Med | Med | `set_color` with the imported file as its look | P1 |
| **Looks with strength** | Named styles and a strength slider | Yes | Yes† | Yes | Med | Med | `set_color` with a named look, chosen from the brief, for example "phone-real" | P0 |
| **Scopes** | Waveform, vectorscope, histogram | Yes | Yes | None found | Low | Med | Agent reads the same measurements to judge its own grade | P1 |
| **Match shots** | Makes two shots look alike | None found (Clip Match removed in 27.0) | Yes† | Yes (CapCut) | Med | Med | Compare tone and skin against one chosen hero shot | P1 |
| **HDR phone and log handling** | Converts HDR phone video so it does not look washed out | Yes | Yes† | Unverified | High | High | Detect the transfer curve, convert at import, note it on the clip | P0 |
| **HDR and Dolby Vision mastering** | Delivers in HDR | Yes | Studio (Dolby Vision) | Unverified | Low | Low | Not planned | SKIP: social clips and ads deliver in standard range |
| **Node grading** | Color as a graph | None found | Yes | None found | Low | Low | Not planned | SKIP: specialist tool; an effect stack covers the need |
| **Reference stills** | Save and compare frames | Partial | Yes† | None found | Low | Low | Keep one hero frame per project | P2 |
| **Grade a whole sequence or group** | One change across many shots | Yes | Yes | Partial | Med | Med | `add_adjustment`, or `paste_attributes` for color only | P1 |
| **Video noise reduction** | Cleans dark, grainy footage | None found (open request) | Studio | Yes (CapCut) | Low | Low | Offer when measured noise is high | P2 |
| **Film look, grain** | Adds texture | Yes† | Yes | Yes† | Low | Low | A little grain also hides AI smoothness | P2 |
| **Product-color guard** | Keeps packaging color true after looks | None found | None found | None found | Low | High | Compare the product with its reference photo, warn past a set difference | P1 |

### 1.8 Effects

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Effect library** | Blur, glow, distort, stylize | Yes | Yes | Yes | Med | Med | `add_effect` from a list where each effect says what it is for | P0 (about 25 good ones) |
| **Effect stack** | Reorder, bypass, remove | Yes | Yes | Partial | Med | Med | `set_effect` for on, off and order; `remove_effects` | P0 |
| **Keyframe any setting, with easing** | Animate effects over time | Yes | Yes | Yes | High | High | `set_keyframes` on any property | P0 |
| **Graph editor** | Shape motion by curve | Yes† | Yes (21) | Yes (CapCut) | Med | Med | Named eases for the agent, a curve for people | P1 |
| **Saved effect presets** | Reuse a look | Yes† | Yes† | Yes† | Med | High | `save_preset` and `apply_preset` (new) | P1 |
| **In, out and loop animations** | One-click entrances and exits | Yes (Film Impact) | Yes† | Yes† | High | High | `set_motion` by preset name | P0 |
| **Blur a face or number plate** | Privacy | Yes (mask and track) | Yes† | Yes (CapCut) | Med | Med | Detect faces or text, track, apply | P1 |
| **Social effects** | Glitch, shake, VHS, light leak | Yes | Yes† | Yes | Med | Med | Use only when the brief's style asks for it | P1 |
| **Beauty and retouch** | Skin and face changes | None found | Studio | Yes† | Low | Low | Off for skincare ads, where it can misstate results | P2 |
| **Stickers, GIFs, emoji** | Social graphics | None found | None found | Yes | Med | Med | `add_sticker` (new) | P1 |
| **Third-party plug-ins** | Effects from other vendors | Yes† | Yes† | None found | Low | Low | Not planned | SKIP: large platform cost with no launch benefit |
| **Upscale** | Raises resolution | None found (open request) | Studio (SuperScale) | Yes (CapCut) | Med | Med | `upscale-video` (planned); offer when a crop falls below 1080 pixels wide | P1 |
| **Flicker removal** | Fixes lamps and screens that pulse on camera | Unverified | Studio† | Yes (CapCut) | Low | Low | Suggest it when brightness pulses; no job for it yet | P2 |
| **Deblur, sharpen** | Rescues soft footage | Partial† (basic sharpen) | Studio (Motion Deblur, UltraSharpen) | Partial | Low | Low | Suggest on soft clips | P2 |
| **Preview cache** | Heavy sections still play smoothly | Yes | Yes† | Yes† (automatic) | High | High | Renders heavy sections while idle | P1 |
| **Visual effect previews** | See an effect before applying it | Yes (27.0) | Yes† | Yes† | Med | Med | Agent returns one still per option | P1 |

### 1.9 Transitions

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Dissolve, dip to color** | Soft changes | Yes | Yes† | Yes† | Med | Med | `set_transition` | P0 |
| **Slide, push, zoom, whip** | Energetic changes | Yes† | Yes† | Yes† | Med | High | `set_transition`, chosen by energy; leave most cuts plain | P0 |
| **Default transition, apply to all** | Speeds up repeat work | Yes | Yes† | Yes† | Med | Med | `set_transition` over a list of cuts | P1 |
| **Length, alignment, handles** | Controls where it sits on the cut | Yes | Yes† | Partial | Med | Med | Check spare frames; shorten instead of failing | P1 |
| **Fix missing handles** | Fills frames that do not exist | Yes (27.0, generative) | None found | None found | Low | Low | Freeze or slow the edge first; generate only when asked | P2 |
| **Generated transition between two shots** | AI move from the last frame to the next first frame | Unverified | None found | Yes† | Low | Med | Send both frames to a video model | P2 |
| **Audio crossfade** | No clicks at cuts | Yes | Yes† | Yes† | High | High | Automatic 5 to 10 ms fade at every speech cut | P0 |
| **Transition with matched sound** | Whoosh on the whip | None found | None found | Yes† | Med | Med | Put the sound's peak on the cut frame | P1 |

### 1.10 Titles and graphics

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Text layers** | Titles anywhere | Yes | Yes | Yes | High | High | `add_text` with a named style | P0 |
| **Own fonts** | Upload brand fonts | Yes† | Yes† | Yes† | Med | High | Loaded from the brand kit; for now only the built-in fonts can be chosen | P0 |
| **Shapes and lines** | Boxes, arrows, bars | Yes | Yes† | Yes† | Med | High | `add_shape` | P0 |
| **Templates with editable fields** | Prebuilt graphics | Yes (MOGRT) | Yes | Yes | High | High | `apply_template` (new) with field values | P1 |
| **Lower thirds** | Name and role | Yes† | Yes† | Yes† | Med | Low | Fill from speaker names | P1 |
| **Animated text** | Words that move | Yes | Yes | Yes | High | High | `set_motion` on text | P0 |
| **Brand kit** | Fonts, colors and logo applied everywhere | Partial | None found | Yes (CapCut Teams, OpusClip) | High | High | `set_brand` once; agent uses only kit fonts and colors unless told otherwise | P0 |
| **Linked styles** | Change once, update every title | Yes† | Unverified | None found | Med | High | Text stores a style name, not a copy | P1 |
| **Hook headline** | Big line for the first 3 seconds | Partial (manual) | Partial (manual) | Yes (OpusClip, Submagic) | High | High | Write 5 to 10 options of under 9 words, place inside the safe zone | P0 |
| **End card and call to action** | Button, offer, logo, web address | Partial (manual) | Partial (manual) | Yes† | Low | High | `add_solid`, `add_text` and logo, filled from the product facts | P0 |
| **Price and offer badges** | "$29 today only" | Partial (manual) | Partial (manual) | Yes† | Low | High | Pull the price from the product record; flag if it may be out of date | P1 |
| **Progress bar** | Shows time left | Partial† (template) | Partial† (template) | Yes† | Med | Low | `add_shape` with the progress shape | P2 |
| **Audiogram** | A moving waveform for a recording with no video | Unverified | Unverified | Yes† (Descript) | Med | Low | Cover image, waveform and captions when there is no picture | P2 |
| **Countdown timer** | Urgency or steps | Partial† (template) | Partial† (template) | Yes† | Low | Med | Use only for a real deadline | P2 |
| **Social post mock-ups** | Comment bubble, chat, review card | Partial (manual) | Partial (manual) | Yes† | Med | High | Fill only with real, sourced text; never invent a review | P1 |
| **Before and after** | Split screen with a moving divider | Partial† (manual) | Partial† (manual) | Yes† | Low | High | Two slots and a wipe; checks ad policy for health claims | P1 |
| **Callouts, arrows, highlights** | Point at a feature | Yes† | Yes† | Yes† | Med | High | `add_shape`, attached to a tracked point | P1 |
| **Layouts that adapt to shape** | Titles stay pinned when 9:16 becomes 1:1 | Yes (responsive design) | Unverified | None found | High | High | Store positions relative to edges and the safe zone | P0 |
| **Fill from a spreadsheet** | One template, many rows | Yes (data-driven MOGRT) | None found | None found | Low | High | Each row becomes a variant | P1 |
| **Logo reveal** | Animated brand sign-off | Yes† (template) | Yes† (template) | Yes† | Low | Med | Short, at the end, never as the opening | P2 |
| **Legal and disclosure text** | Readable small print | Partial (manual) | Partial (manual) | None found | Low | High | Add the required line, check its size and time on screen | P0 |
| **Charts from speech** | Spoken numbers become graphics | None found | Partial | Yes (OpusClip) | Med | Med | Detect spoken numbers, offer a chart with the exact figure | P2 |
| **Motion graphics from a prompt** | Describe it, get an editable graphic | Partial (After Effects) | None found | Partial | Med | Med | Build from text, shapes and keyframes so it stays editable | P1 |

### 1.11 Captions

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Speech to captions** | Automatic subtitles | Yes | Studio | Yes | High | High | `add_captions` from the existing transcript | P0 |
| **Caption editor** | Fix text and timing, split, merge | Yes | Yes | Yes | High | High | `edit_caption`, by word rather than whole block | P0 |
| **Word-level timing** | Each word has its own time | Yes | Studio (animated subtitles) | Yes† | High | High | Comes from the transcript and follows every cut | P0 |
| **Spoken-word highlight** | The current word lights up | None found (open requests) | Studio | Yes | High | High | `set_caption_style` | P0 |
| **Single-word captions** | One word at a time | Yes (26.3) | Partial (template) | Yes† | High | High | `add_captions` with one word per caption | P0 |
| **Caption style presets** | Looks that can be saved | Yes | Yes | Yes | High | High | `set_caption_style` | P0 |
| **Keyword emphasis, emoji** | Colors or enlarges key words | None found | None found | Yes (OpusClip) | High | Med | `edit_caption` to mark one or two words per phrase | P0 (keywords); P1 (emoji) |
| **Speaker colors** | One color per person | Unverified | Unverified | Yes† | Med | Low | From speaker labels | P1 |
| **Keep clear of faces, product, app buttons** | Captions move when they would cover something | None found | None found | Unverified | High | High | Test each caption box against face, product and safe-zone boxes | P0 |
| **Caption files in and out** | SRT and VTT exchange | Yes (SRT) | Yes | Yes† | Med | Med | SRT and VTT readers and writers exist; `write_captions` places the lines | P1 |
| **Burned in or separate file** | Choose per export | Yes | Yes | Yes† | High | High | Burn in for social, separate file for YouTube | P0 |
| **Translate captions** | Other languages | Yes (27+ languages) | Unverified | Yes (VEED) | Med | Med | `write_captions` makes one set for now; a track per language is new. Check reading speed | P1 |
| **Glossary** | Brand and product names always spelled right | None found (open requests) | None found | Yes† | High | High | New list in the brand kit, applied to every transcript; learns from each correction | P0 |
| **Censor and bleep** | Hides swearing in text and sound | Yes (word list, then mute or bleep) | Unverified | Yes† | Med | Low | One word list drives both the text mask and the tone | P1 |
| **Find and replace** | Fix one word everywhere | Yes† | Yes (21) | Unverified | Med | Med | `replace_words` | P1 |
| **Reading speed and line rules** | Limits length, lines and time on screen | Yes† | Yes† | Partial | Med | Med | Starting default: 2 lines and about 20 characters per second | P1 |
| **Low-confidence words flagged** | Shows which words to check | Yes (faint underline, users say) | Unverified | Unverified | High | High | Underline words the transcriber was unsure of; check names against the glossary too, because confident errors slip past | P1 |

### 1.12 Audio

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Clip volume, volume keyframes, fades** | Basic levels | Yes | Yes | Yes | High | High | `set_audio` in dB | P0 |
| **Track mixer and buses** | Console-style mixing | Yes† | Yes | None found | Low | Low | Per-track volume is enough at launch | P2 |
| **Level and loudness meters** | See peaks and LUFS | Yes† | Yes | Unverified | Med | Med | Agent reads integrated loudness and true peak | P0 |
| **Equalizer** | Shapes tone | Yes | Yes (6-band) | Yes† | Med | Low | Presets: voice clarity, remove rumble, phone | P1 |
| **Compressor, limiter, gate** | Evens out level | Yes | Yes | Unverified | Med | Med | Voice compressor amount; a limiter always on at the master | P0 (master limiter); P1 (rest) |
| **Noise removal, voice isolation** | Cleans up speech | Yes | Studio | Yes | High | High | `clean-voice` (planned) on flagged clips; keep a strength slider | P0 |
| **De-reverb, de-ess** | Reduces room echo and harsh S sounds | Yes | Yes† | Yes† | Med | Med | Offer when echo is measured | P1 |
| **One-click studio voice** | All the speech fixes at once | Yes (Enhance Speech) | Studio | Yes (Descript Studio Sound) | High | High | `clean-voice` (planned) plus `set_audio`; suggested for phone audio, always reversible | P1 |
| **Auto ducking** | Music drops under speech | Yes | Yes | Yes | High | High | `set_track` with ducking on | P0 |
| **Loudness normalization** | Consistent playback level | Yes | Yes | Yes (CapCut Pro) | High | High | Target set by `set_sequence`; -14 LUFS and -1 dBTP is a common default, not a platform rule | P0 |
| **Match levels between speakers** | Two voices, one level | Yes | Yes (Dialogue Leveler is free, Dialogue Matcher is Studio) | Yes | High | Med | Gain per speaker from transcript ranges | P1 |
| **Fix sound in one ear** | Plays a one-sided voice in both ears, or splits two mics apart | Yes (Fill Left with Right) | Yes† | Unverified | High | Med | Detect a silent or lopsided channel at import; needs a channel option on `set_audio` | P0 |
| **Music library** | Licensed tracks | Yes (Adobe Stock) | None found | Yes | High | High | Filter by mood, tempo and a license that covers the destination | P1 |
| **Retime music to fit** | The track ends when the video ends | Yes (Remix) | Studio† (Music Editor) | None found | Med | High | Cut on bar lines, keep the real ending | P1 |
| **Sound-effect library** | Whoosh, click, pop | Yes† | Yes† | Yes | High | High | Place by event: cut, text pop, product tap | P1 |
| **AI sound effects** | Made from a description | Yes | None found | Unverified | Med | Med | `sound-effect` (planned) | P1 |
| **AI music** | Made from a description | Yes (beta) | None found | Yes† | Med | High | `music` (planned) to an exact length, license recorded | P1 |
| **Ambience from the picture** | Background sound for a shot | Yes (beta) | None found | None found | Low | Low | For silent AI shots | P2 |
| **Record voiceover** | Speak over the timeline | Yes† | Yes† | Yes† | Med | High | Show the script line by line, keep every take | P0 |
| **Text to speech** | Generated voice | None found on desktop (Firefly web) | Studio (4 voices plus custom) | Yes | Med | High | `voiceover` (planned) per beat; word times feed the captions | P0 |
| **Voice cloning with consent** | The brand's own voice | Unverified | Studio | Yes | Med | High | `clone-voice` (planned); needs a recorded consent statement, stored with the voice | P1 |
| **Voice conversion** | Perform in one voice, hear another | None found | Studio† (Voice Convert) | Yes (Arcads) | Low | Med | Keep the timing, change the voice | P2 |
| **Dubbing with lip sync** | Other languages | Partial (Firefly web) | None found | Yes (HeyGen, CapCut, Descript) | Med | Med | Translate, `voiceover` and `lipsync` (planned), then a native-speaker review step | P1 |
| **Split voice, music, effects** | Separates a mixed track | Yes (Enhance Audio) | Studio | Yes (CapCut Pro, one review) | Med | Med | Rescue speech from clips with music baked in | P1 |
| **Separate overlapping voices** | Two people on one track | Yes (27.0, 1 credit per second) | Partial (Dialogue Separator) | None found | Med | Low | On request, cost shown first | P2 |
| **Fix a word by typing** | Replaces a misread word in the same voice | None found | None found | Yes (Descript) | Med | Med | Only with that speaker's consent on file | P1 |
| **Sync drift correction** | Fixes long recordings that slip out of sync | Partial† (manual) | Partial† (manual) | Unverified | Med | Low | Measure the offset at both ends, stretch the audio slightly | P1 |
| **Automatic mix** | Balances everything in one click | None found | Studio (Audio Assistant) | None found | Med | Med | Match levels, duck, limit, then measure the result | P1 |
| **VST plug-ins** | Third-party audio tools | Yes† | Yes† | None found | Low | Low | Not planned | SKIP: costly to host; the built-in chain covers speech and ads |
| **Surround and spatial sound** | 5.1, Atmos | Yes† | Yes† | None found | Low | Low | Not planned | SKIP: feeds play in stereo or mono |
| **Dialogue replacement, foley** | Film sound tools | None found | Yes | None found | Low | Low | Not planned | SKIP: film post-production workflow |

### 1.13 AI assist

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Chat agent on the timeline** | Ask for an edit in words | Yes (AI Assistant) | Studio (outside agents over MCP) | Yes (CapCut Edit Pilot, Descript, OpusClip) | High | High | Uses the same command list as the buttons | P0 |
| **Native, editable results** | Agent output is ordinary clips | Yes | Studio (through outside agents) | Partial | High | High | Marks AI-made clips; never flattens to a finished file | P0 |
| **Undo per agent turn** | One step back for a whole request | Yes | Unverified | Partial (complaints) | High | High | Group every command in a turn into one undo step | P0 |
| **Plan first, permission levels** | See what will change before it does | Yes (3 modes) | Partial (set in the outside agent) | Yes (Riverside) | High | High | Dry run returns a summary: "removes 14 s, moves 3 clips" | P0 |
| **Cost estimate and spending cap** | Know the price before the click | Partial (media tool yes, assistant no) | Not applicable | Partial (Riverside shows a price) | High | High | Estimates, an approval limit and a monthly budget are planned; add a cap per project | P0 |
| **Protect tracks from AI** | Hands-off zones | Unverified (has track locks) | Unverified (has track locks) | None found | High | High | `set_track` with aiLocked; agent commands on it are refused | P0 |
| **Find the moments in a long video** | An hour in, short clips out | None found | None found | Yes (OpusClip, CapCut, Descript; TikTok Smart Split is free) | High | Low | `add_candidates`, scored on opening line, self-contained story and payoff, then `build_clips` | P0 |
| **Find clips by prompt** | "Every time she mentions price" | Partial (search) | Studio (search) | Yes (OpusClip) | High | Med | Request becomes time ranges, then a candidate list | P1 |
| **Ranking with reasons** | Why this clip, and what is weak | None found | None found | Partial (OpusClip score) | High | Med | Show the opening line and one risk; do not claim to predict views | P1 |
| **Hook variations** | Several openings for one video | None found | None found | Partial (OpusClip adds one styled hook; ad tools vary the whole ad) | High | High | `add_hooks`: vary spoken line, on-screen text and first frame, each from a different angle | P0 |
| **Cold open** | Moves the best line to the front | None found | None found | Unverified | High | High | `duplicate_clips` on the strongest 2 to 4 s, then `move_clips` to the start | P0 |
| **First cut from raw footage** | An assembled draft | Yes (assistant; Firefly Quick Cut) | Studio (IntelliScript, needs a script) | Yes (CapCut Auto-Edit, OpusClip) | Med | High | `build_ads` from a script: takes per beat, then B-roll, text and sound | P0 |
| **Match script to takes** | Each script line finds its best take | Partial (Paper Edit) | Studio (IntelliScript) | Unverified | Med | High | Align script to transcripts, list the lines nobody filmed | P1 |
| **B-roll from the user's own footage** | Covers talking with relevant shots | Partial | Partial | Partial (mostly stock or AI) | High | High | Match line meaning to shot descriptions; never cover the product demo | P0 |
| **AI-made B-roll** | Fills in missing shots | Yes (Generative Media Tool) | None found | Yes (OpusClip, 10 credits each) | Med | High | Only where no real shot fits, and labeled | P1 |
| **Variant matrix** | Hooks x bodies x calls to action x shapes | None found | None found | Partial (Creatify batch) | Med | High | `build_ads`; today it crosses hooks with shapes, not bodies or calls to action | P0 |
| **Angle, brief and script writer** | From product facts to scripts | None found | None found | Yes (ad tools) | Low | High | `add_angles`, `add_script`; confirmed facts only, each claim linked to its source | P0 |
| **Borrow a reference ad's structure** | Its timing and beats, not its content | None found | None found | Yes (Creatify Ad Clone) | Low | High | Extract beat lengths and shot types into `add_script`, refill with own footage | P1 |
| **Pattern interrupts** | Something changes every few seconds | None found | None found | Yes† | High | High | Find stretches with no visual change; suggest a punch-in, text or cutaway | P1 |
| **Titles, descriptions, hashtags** | Post copy | None found | None found | Yes† | High | Med | One set per platform from the transcript | P1 |
| **Cover frame** | Picks and titles a thumbnail | Partial | Partial | Yes† | Med | Med | Score frames for focus, open eyes and expression | P1 |
| **Eye-contact correction** | Turns eyes to the camera | None found | None found | Yes (Descript, Submagic, CapCut mobile) | Med | Med | Opt-in, shown side by side | P2 |
| **Quality check before export** | A second look for mistakes | None found | None found | Partial (vendor claims) | High | High | Watch the render for clipped words, covered captions, wrong logos and typos | P0 |
| **Claims and ad-policy check** | Flags risky wording | None found | None found | None found | Low | High | Word rules (started in marketing/compliance.ts) plus a model; quote the text, suggest a rewrite | P1 |
| **Saved recipes** | Reuse a whole editing setup | Yes (custom skills) | Partial (scripts) | Yes (OpusClip Recipes) | High | High | Save the last run's steps and settings | P1 |
| **Match a reference video's style** | Pace, captions, color | None found | None found | Unverified | Med | Med | Measure cut rate, caption style and palette; propose settings | P2 |
| **Batch operations** | The same change over many clips | Yes | Yes (scripting) | Yes (Edit Pilot, Creatify) | High | High | One plan, one approval, a progress list | P1 |
| **Outside agents over MCP** | Claude or ChatGPT can drive the editor | None found (private beta planned for early 2027) | Studio (since 21.1) | Partial (plug-ins reported) | Med | Med | Expose the same commands over MCP | P1 |
| **Own API keys and model choice** | Pay providers directly | None found (own model not supported) | Partial (own agent) | None found | High | High | A key per vendor and a default model per task are planned; keys never leave the server | P0 |
| **Learn from ad results** | Feeds performance numbers back | None found | None found | Partial | Low | High | Join results by file name; compare hooks and angles, not single ads | P1 |
| **Brand memory** | Remembers preferences and corrections | Unverified | None found | Partial | Med | High | Editable notes per brand, visible to the user | P1 |

### 1.14 Generative

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Text to video** | A shot from a description | Yes | None found | Yes | Low | High | `text-to-video` (planned), cost shown first | P1 |
| **Image to video** | Animates a product photo | Partial | None found | Yes | Low | High | `image-to-video` (planned) from the real photo; check the label in the last frame | P0 |
| **Same product or person across shots** | Reference images | Partial | None found | Yes (CapCut) | Low | High | Reference images (planned): attach the same set to every shot in a script | P1 |
| **First and last frame control** | Sets start and end | Yes† | None found | Yes† | Low | Med | `image-to-video` (planned) also takes an end image; use for transitions and reveals | P1 |
| **Extend a clip's end** | A little extra footage | Yes (up to 2 s of video) | None found | None found | Low | Med | On request only; try a freeze or slow-down first | P2 |
| **Image generation and editing** | Stills and backgrounds | Yes (27.0) | None found | Yes | Med | High | `text-to-image` and `edit-image` (planned) | P0 |
| **Product scenes** | The real product in a new setting | Partial (Firefly) | None found | Yes | Low | High | `text-to-image` (planned) for the background only; place the real cut-out on top, match the light | P0 |
| **AI presenter** | An avatar reads the script | None found | None found | Yes (HeyGen, Creatify, Arcads) | Low | High | `avatar` (planned); sets the disclosure flag automatically | P1 |
| **Own avatar with consent** | Digital twin | None found | None found | Yes (HeyGen, Captions) | Low | Med | Consent video required before first use | P2 |
| **Lip sync to new audio** | Mouth matches new words | Partial (Firefly, enterprise) | None found | Yes | Low | Med | `lipsync` (planned); swap hooks on the same presenter | P1 |
| **Product in hand** | A presenter holds the item | None found | None found | Partial (reported weak) | Low | High | Prefer real hand footage; check generated shots against the reference photo | P1 |
| **Virtual try-on** | Clothes on a model | None found | None found | Yes (Meta) | Low | Med | Not at launch | P2 |
| **Change a filmed shot by prompt** | Video-to-video edit | Unverified | None found | Partial (CapCut, AI-made shots only) | Low | High | `edit-video` (planned); mask the area first, compare before replacing | P2 |
| **Regenerate only the bad part** | Fix seconds, not the whole shot | None found | None found | Yes (CapCut) | Med | High | Send only the failing range, splice the result in | P1 |
| **Camera move control** | Push in, orbit, pan | Partial (partner models) | None found | Yes† | Low | Med | Named moves in the prompt builder | P2 |
| **Compare takes** | Side by side, keep all | Unverified | None found | Yes† | Med | High | Keep every paid take in the bin | P1 |
| **Upscale generated shots** | 720p to 1080p or 4K | None found | Studio (SuperScale) | Yes (CapCut) | Low | Med | `upscale-video` (planned), after choosing a take, not before | P1 |
| **Queue, retry, fair charging** | Jobs survive a refresh; failures cost nothing | Partial | Not applicable | Partial (top complaint) | High | High | Planned: a request that may have been charged is never resent without asking. Show what was billed | P0 |
| **Provenance record** | Model, prompt, date, C2PA | Yes† | None found | Partial (TikTok label) | Med | High | Generated assets already store vendor, model, prompt and cost; add C2PA at export | P0 (record); P2 (C2PA) |
| **Synthetic-person flag and disclosure** | Marks AI performers and adds the notice | None found | None found | Partial (TikTok auto label) | Low | High | Set at generation; export asks for the market and adds the line | P0 |

### 1.15 Export and delivery

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **H.264 and HEVC** | The standard files | Yes | Yes | Yes† | High | High | Export job (planned) with a preset | P0 |
| **Platform presets** | Right size and rate per app | Yes | Yes | Yes† | High | High | Chosen from the sequence's placement | P0 |
| **Resolution, frame rate, bitrate** | Manual control | Yes | Yes | Yes | High | High | Accepts explicit values | P0 |
| **Batch export** | Many sequences at once | Yes | Yes | Unverified | High | High | Export every approved variant | P0 |
| **Every shape in one go** | 9:16, 4:5, 1:1 and 16:9 together | Partial (manual) | Partial (manual) | Partial (manual) | High | High | One job per linked format | P0 |
| **Background export** | Keep editing while it renders | Yes | Studio (new in 21) | Yes† (cloud tools) | High | High | Progress, cancel, resume | P0 |
| **File naming rules** | brand_offer_hook02_body01_cta03_9x16_v1 | Partial | Yes† | None found | Med | High | Names come from variant tags, so results can be joined later | P0 |
| **ProRes or DNx master** | High-quality file for other tools | Yes† | Yes | None found | Low | Med | ProRes export (planned), on request | P2 |
| **Transparent export** | Overlays with alpha | Yes† | Yes† | Unverified | Low | Med | ProRes 4444 or WebM export (planned) | P2 |
| **Timeline interchange** | XML, OTIO or EDL to Premiere or Resolve | Yes | Yes | Partial (OpusClip Pro yes, CapCut no) | High | High | A Final Cut XML writer exists and lists what will not carry over; OTIO is new | P1 |
| **Caption files** | SRT, VTT | Yes | Yes | Yes† | Med | Med | SRT and VTT writers exist; one file per language | P0 |
| **Post to platforms** | Direct publishing | Yes | Yes | Yes | High | Med | Start with download: TikTok keeps posts from unaudited apps private | P1 |
| **Scheduling** | Post later | None found | None found | Yes (OpusClip, Riverside, Pippit) | Med | Low | After publishing works | P2 |
| **Send to an ad account** | Upload to Meta, TikTok, Google Ads | None found | None found | Partial | Low | High | As paused drafts; a person launches | P1 |
| **Save a still** | Cover image or packshot | Yes† | Yes† | Yes† | Med | Med | PNG export (planned) | P1 |
| **Pre-flight check** | Length, size, safe zone, loudness, license, disclosure | None found | None found | None found | High | High | Runs on every export; blocks errors, lists warnings | P0 |
| **GIF or WebP** | Short loops | Yes† | Yes† | Yes† | Low | Low | GIF export (planned), on request | P2 |
| **Audio only, separate stems** | Voice, music and effects apart | Yes† | Yes† | Yes† | Low | Low | WAV and MP3 export (planned); separate stems are new | P2 |
| **Review link** | Share for comments | Yes (Frame.io) | Yes† | Yes (CapCut, one source) | Med | High | Comments come back as timeline markers | P1 |
| **HDR, IMF, cinema packages** | Broadcast and film delivery | Partial† | Yes | None found | Low | Low | Not planned | SKIP: clips and ads never need it |
| **Export a range** | In to out only | Yes† | Yes† | Unverified | Med | Med | `set_range`, then export | P1 |

### 1.16 Project and workflow

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Autosave, crash recovery** | Never lose work | Yes† | Yes† | Partial (lost-work complaints) | High | High | Log every command; replay after a crash | P0 |
| **Named versions** | Save, compare, restore | Partial | Yes (21 snapshots) | Unverified | High | High | Automatic backups are planned; add names, and save one before every large agent run | P1 |
| **Project templates** | Start from a prepared project | Yes† | Yes† | Yes | High | High | Recipe, brand kit and track layout together | P1 |
| **Linked variants** | Change the body once; every hook version updates | Partial† (nests) | Partial† (nests) | None found | High | High | Treat the script as the master and rerun `build_ads`; shared sections by reference later | P1 |
| **Comments and approval** | Client feedback on a frame | Yes (Frame.io) | Yes† | Yes (CapCut, one source) | Med | High | Turn a comment into a proposed edit | P1 |
| **Two people editing at once** | Live co-editing | Yes (Team Projects, with locks) | Yes (bin and timeline locks) | Unverified (disputed) | Low | Med | Not at launch | P2 |
| **Roles and permissions** | Viewer, editor, admin | Yes† | Yes† | Partial (CapCut Teams) | Low | Med | Agent inherits the user's role | P2 |
| **Client workspaces** | Keeps brands apart | Partial | Partial | Partial | Med | High | Brand kit, voices, keys and memory never cross over | P1 |
| **Works on local files** | No upload needed to start | Yes | Yes | Partial | Med | Med | Only media sent to a provider leaves the machine; ask once per provider | P1 |
| **Archive, collect files** | Packs a project for storage | Yes† | Yes† | None found | Low | Low | `collect_project` (new) | P2 |
| **Panel layouts** | Arrange the workspace | Yes | Yes† | None found | Med | Med | Separate layouts for clips, ads and full edit | P1 |
| **Open other editors' projects** | Start from a Premiere or Resolve timeline | Yes | Yes | None found | Med | Med | OTIO or XML import | P2 |
| **Smooth playback** | Real time with captions and effects on | Yes† | Yes† | Yes† | High | High | Lower preview quality before dropping frames | P0 |
| **Loop and full-screen playback** | Replays a range, hides the interface | Yes† | Yes† | Yes† | Med | Med | Hands-on only; no agent use | P1 |
| **Credits and cost ledger** | What was spent, and on what | Partial (per response) | Not applicable | Partial | High | High | Spend log (planned), which also marks amounts that are estimates | P0 |
| **Plug-in and script access** | Automate from outside | Yes† | Studio | None found | Low | Low | The command list already covers this | P2 |
| **Phone version** | Edit or capture on mobile | Yes (iPhone, Android) | Partial (iPad) | Yes | Med | Low | Not at launch; a review page that works on phones comes first | P2 |
| **Alerts for long jobs** | Know when it is done | Unverified | Unverified | Unverified | Med | Med | Notify on finish, failure or a needed choice | P1 |
| **Clear data terms** | Who owns it, and no training on it | Yes† | Partial† (AI tools run on your computer) | Partial (CapCut terms disputed) | High | High | Show which provider receives which file | P0 |
| **Record of AI actions** | Who or what changed this | Partial | None found | None found | Med | High | Actor, time, command and cost on every change | P1 |

### 1.17 Shortcuts

| Feature | What it does | Premiere | Resolve | CapCut-class | Matters for clips? | Matters for ads? | How an AI agent could do it | Priority |
|---|---|---|---|---|---|---|---|---|
| **Premiere-style defaults** | Muscle memory carries over | Yes | Yes† (preset) | Yes (reported preset) | High | High | Hands-on only; no agent use | P0 |
| **Switchable presets** | Premiere, Resolve, Final Cut, CapCut | Yes† | Yes† | Yes† | Med | Med | Ask which editor the user comes from, offer that preset | P1 |
| **Custom keys** | Remap anything | Yes | Yes† | Yes | Med | Med | "Make S split" edits the key map | P1 |
| **J, K, L playback** | Shuttle in steps of speed | Yes | Yes | Unverified | High | High | Hands-on only; no agent use | P0 |
| **Command palette** | Type to run any command | None found | None found | None found | Med | Med | Shows the same list the agent uses, with costs | P1 |
| **Modifier drag** | Alt to copy, Ctrl to ripple | Yes | Yes† | Partial | Med | Med | Hands-on only; no agent use | P1 |
| **On-screen key guide** | Press ? to see the keys | Yes† | Yes† | Yes† | Med | Med | Agent replies name the key for next time | P1 |
| **Macros** | Several commands on one key | None found | Partial (scripts) | None found | Low | Low | Saved recipes cover this | P2 |
| **Voice commands** | "Cut the pause before this" | Unverified | Unverified | Unverified | Med | Med | Resolve "this" from the selection and playhead | P2 |

### 1.18 Openings: features I found in neither Premiere nor Resolve

These are the P0 and P1 rows above that are rated High for at least one job. "None found" is not proof that a feature is missing.

| Feature | Clips | Ads | CapCut-class tools | Priority |
|---|---|---|---|---|
| Cut down to a target length | High | High | Partial | P0 |
| Keep clear of faces, product, app buttons | High | High | Unverified | P0 |
| Glossary | High | High | Yes† | P0 |
| Hook variations | High | High | Partial (OpusClip adds one styled hook; ad tools vary the whole ad) | P0 |
| Cold open | High | High | Unverified | P0 |
| Quality check before export | High | High | Partial (vendor claims) | P0 |
| Pre-flight check | High | High | None found | P0 |
| Keyword emphasis, emoji | High | Med | Yes (OpusClip) | P0 |
| Variant matrix | Med | High | Partial (Creatify batch) | P0 |
| Product page import | Low | High | Yes (Pippit, Creatify) | P0 |
| Find the moments in a long video | High | Low | Yes (OpusClip, CapCut, Descript; TikTok Smart Split is free) | P0 |
| Angle, brief and script writer | Low | High | Yes (ad tools) | P0 |
| Synthetic-person flag and disclosure | Low | High | Partial (TikTok auto label) | P0 |
| Pattern interrupts | High | High | Yes† | P1 |
| Import from a link | High | Med | Yes (OpusClip) | P1 |
| Ramp presets | Med | High | Yes (CapCut) | P1 |
| Ranking with reasons | High | Med | Partial (OpusClip score) | P1 |
| Titles, descriptions, hashtags | High | Med | Yes† | P1 |
| Regenerate only the bad part | Med | High | Yes (CapCut) | P1 |
| Product-color guard | Low | High | None found | P1 |
| Borrow a reference ad's structure | Low | High | Yes (Creatify Ad Clone) | P1 |
| Claims and ad-policy check | Low | High | None found | P1 |
| Learn from ad results | Low | High | Partial | P1 |
| AI presenter | Low | High | Yes (HeyGen, Creatify, Arcads) | P1 |
| Product in hand | Low | High | Partial (reported weak) | P1 |
| Send to an ad account | Low | High | Partial | P1 |

## 2. Keyboard shortcuts professionals expect

These are Premiere's defaults. Offering them as the starting preset lets editors use the tool without relearning.

**Checked against:** "Adobe" is Adobe's own shortcut pages. "Lists" is third-party shortcut lists or guides only. "Memory" is product knowledge that I could not confirm today. Adobe's pages are up to 18 months old, so check the odd ones in Premiere's own shortcut panel.

| Action | Windows | Mac | Checked against |
|---|---|---|---|
| **Playback** | | | |
| Play or stop | Space | Space | Lists |
| Shuttle back, stop, forward (press again to speed up) | J, K, L | J, K, L | Adobe |
| Step 1 frame back or forward | Left, Right | Left, Right | Lists |
| Step 5 frames back or forward | Shift+Left, Shift+Right | Shift+Left, Shift+Right | Lists |
| Previous or next cut | Up, Down | Up, Down | Adobe |
| Play around the playhead | Shift+K | Shift+K | Lists |
| Play in to out | Ctrl+Shift+Space | Opt+K | Lists |
| **Marking** | | | |
| Mark in, mark out | I, O | I, O | Adobe |
| Go to in, go to out | Shift+I, Shift+O | Shift+I, Shift+O | Adobe |
| Clear in and out | Ctrl+Shift+X | Opt+X | Adobe |
| Mark clip, mark selection | X, / | X, / | Adobe |
| Add marker | M | M | Adobe |
| Next marker, previous marker | Shift+M, Ctrl+Shift+M | Shift+M, Shift+Cmd+M | Adobe |
| **Tools** | | | |
| Selection | V | V | Lists |
| Track select forward | A | A | Lists |
| Ripple edit | B | B | Adobe |
| Rolling edit | N | N | Adobe |
| Rate stretch | R | R | Lists |
| Razor | C | C | Lists |
| Slip | Y | Y | Adobe |
| Slide | U | U | Lists |
| Pen, type, hand, zoom | P, T, H, Z | P, T, H, Z | Lists |
| **Cutting and trimming** | | | |
| Cut at the playhead (add edit) | Ctrl+K | Cmd+K | Adobe |
| Cut all tracks | Ctrl+Shift+K | Shift+Cmd+K | Lists |
| Ripple trim previous cut to playhead | Q | Q | Adobe |
| Ripple trim next cut to playhead | W | W | Adobe |
| Extend selected edit to playhead | E | E | Adobe |
| Delete, leaving a gap | Delete | Delete | Memory |
| Ripple delete | Shift+Delete | Shift+Forward Delete | Adobe. An older Adobe table gives Alt+Backspace and Opt+Delete |
| Insert, overwrite | , and . | , and . | Adobe |
| Lift, extract | ; and ' | ; and ' | Adobe |
| Open trim mode | Shift+T | Cmd+T | Adobe |
| Switch trim type | Shift+T | Ctrl+T | Adobe. The Windows key clashes with trim mode, so one entry is probably wrong |
| Trim 1 frame back or forward | Ctrl+Left, Ctrl+Right | Opt+Left, Opt+Right | Adobe |
| Nudge clip 1 frame (add Shift for 5) | Alt+Left, Alt+Right | Cmd+Left, Cmd+Right | Adobe |
| Slip clip 1 frame | Ctrl+Alt+Left, Ctrl+Alt+Right | Opt+Cmd+Left, Opt+Cmd+Right | Adobe |
| Slide clip 1 frame | Alt+, and Alt+. | Opt+, and Opt+. | Adobe for Windows, memory for Mac |
| **Clips** | | | |
| Speed and duration | Ctrl+R | Cmd+R | Adobe (blank on one of its pages) |
| Audio gain | G | G | Adobe |
| Turn a clip on or off | Shift+E | Shift+Cmd+E | Adobe |
| Link or unlink | Ctrl+L | Cmd+L | Adobe |
| Group | Ctrl+G | Cmd+G | Adobe |
| Match frame | F | F | Adobe |
| Reverse match frame | Shift+R | Shift+R | Lists |
| Make subclip | Ctrl+U | Cmd+U | Lists |
| Cut, copy, paste | Ctrl+X, Ctrl+C, Ctrl+V | Cmd+X, Cmd+C, Cmd+V | Adobe (older page) |
| Paste and push later clips along | Ctrl+Shift+V | Shift+Cmd+V | Adobe (older page) |
| Paste attributes | Ctrl+Alt+V | Opt+Cmd+V | Adobe |
| Apply video transition | Ctrl+D | Cmd+D | Adobe |
| Apply audio transition | Ctrl+Shift+D | Shift+Cmd+D | Adobe |
| Default transitions on the selection | Shift+D | Shift+D | Lists (one says audio only) |
| **Timeline and panels** | | | |
| Snapping on or off | S | S | Adobe |
| Zoom in, zoom out | = and - | = and - | Adobe |
| Fit the sequence in view | \\ | \\ | Lists |
| Render in to out | Enter | Enter | Adobe |
| Project, Source, Timeline, Program, Effect Controls | Shift+1 to Shift+5 | Shift+1 to Shift+5 | Adobe |
| Enlarge the panel under the pointer | Accent key, left of 1 | Accent key, left of 1 | Lists |
| New text layer | Ctrl+T | Unverified | Lists for Windows. They give Cmd+T on Mac, which Adobe lists for trim mode |
| **Multicam** | | | |
| Cut to camera 1 to 9 while playing | 1 to 9 | 1 to 9 | Adobe |
| Show the multicam view | Shift+0 | Shift+0 | Lists. One says it may need assigning first |
| **Project** | | | |
| New sequence | Ctrl+N | Cmd+N | Adobe |
| Import | Ctrl+I | Cmd+I | Adobe |
| Save | Ctrl+S | Cmd+S | Adobe |
| Export media | Ctrl+M | Cmd+M | Adobe |
| Export a still frame | Ctrl+Shift+E | Unverified | Lists for Windows. They give three different Mac keys |
| Undo, redo | Ctrl+Z, Ctrl+Shift+Z | Cmd+Z, Shift+Cmd+Z | Adobe |
| Select all, deselect all | Ctrl+A, Ctrl+Shift+A | Cmd+A, Shift+Cmd+A | Adobe |
| Open the shortcut panel | Ctrl+Alt+K | Opt+Cmd+K | Lists |

**If the editor runs in a browser tab,** the browser keeps Ctrl or Cmd with N, T and W for itself. New sequence and new text layer then need different keys, unless people install the editor as an app. Test the other clashes too, such as Cmd+M (minimize) and Ctrl or Cmd with R (reload). This is general browser knowledge, not something I looked up today.

## 3. What the AI tools get wrong

### 3.1 What people use each tool for

Ratings are snapshots seen in December 2026. Trustpilot counts differ between its regional pages.

| Tool | What people rely on it for | Main complaints | Ratings seen |
|---|---|---|---|
| Adobe Premiere | Depth, and working with other Adobe apps | Subscription cost, learning curve, crashes | [G2](https://www.g2.com/products/adobe-premiere-pro/reviews) about 4.5 |
| CapCut | Captions, templates and effects (no solid survey found) | Charges after cancelling, features moved behind Pro, paywall at export | [Trustpilot](https://www.trustpilot.com/review/www.capcut.com) 1.2, about 1,400 reviews |
| Descript | Editing by transcript, filler removal, ease of use | Credits, unwanted agent edits, lost edits, sync | [G2](https://www.g2.com/products/descript/reviews?qs=pros-and-cons) about 4.6; [Trustpilot](https://www.trustpilot.com/review/descript.com) 2.5 to 3.0 |
| OpusClip | A fast first pass at finding and captioning clips | Locked or expired credits, limited editing, hit-or-miss picks | [Trustpilot](https://www.trustpilot.com/review/opus.pro) 4.0; [G2](https://www.g2.com/products/opusclip/reviews) 4.7 |
| Captions (company now called Mirage) | Phone captions and talking-head clean-up (little independent evidence) | Credits spent correcting AI edits, features moved to a second paid app | Not recorded |
| Submagic | Accurate captions, quick support | Stuck exports, surprise upgrade charges, limited API | [Trustpilot](https://www.trustpilot.com/review/submagic.co) about 4.5 |
| Riverside | Remote recording quality, silence and filler cuts | Editor lacks precision, some lost recordings | [G2](https://www.g2.com/products/riverside-fm-riverside-fm/reviews) 4.8 |
| VEED | Quick subtitles and edits in the browser | Renewals and refunds, slow exports, lag | [Trustpilot](https://www.trustpilot.com/review/veed.io) about 4.3 |
| Creatify | Turning a product link into an ad quickly | Credits lost on failed renders, refused refunds, wrong logos | [Trustpilot](https://www.trustpilot.com/review/creatify.ai) 3.5; [G2](https://www.g2.com/products/creatify-labs-inc-creatify-ai/reviews) 4.8 |
| Arcads | Large library of AI actors, speech-to-speech | Refunds, lip sync, stock actors that cannot hold a product | [Trustpilot](https://www.trustpilot.com/review/arcads.ai) 2.5 |
| HeyGen | Realistic avatars, many languages | Retries billed in full, cancellations not honored | [Trustpilot](https://www.trustpilot.com/review/heygen.com) about 4.3; [G2](https://www.g2.com/compare/creatify-labs-inc-creatify-ai-vs-heygen) 4.8 |
| AdCreative.ai | Fast product ads from brand assets | Trials that turn into paid plans, repetitive designs | [Trustpilot](https://www.trustpilot.com/review/adcreative.ai) 3.4; [G2](https://www.g2.com/products/adcreative-ai/reviews) 4.3 |
| Icon | It launched as an "AI Admaker" and now sells [human-made ads](https://icon.com/) | Buyers complained that the automated product fell short. Reports conflict on whether the company [wound down](https://shuttergen.com/research/icon-ai-teardown) in March 2026 or is [still trading](https://www.trylapis.com/resources/icon-alternatives-ai-ads) | Trustpilot 3.4 to 4.0 in secondary sources, which mix the old AI product with the new service |
| Meta Advantage+ creative | AI versions of ads inside Ads Manager | Switched on by default, changes brands did not ask for | Not applicable |
| TikTok Symphony, Smart Split | Free avatars, AI video and clipping inside TikTok | Automatic AI label; built for TikTok only | Not applicable |
| Google Ads Asset Studio | [Image-to-video up to 10 seconds](https://business.google.com/en-all/accelerate/announcements/veo-google-ads/) inside Google Ads | None found | Not applicable |

### 3.2 Recurring complaints, and what to build instead

Evidence is **strong** when it comes from an official page, news reporting, a law firm, or many reviews across several tools. It is **medium** for a smaller number of user reports, and **weak** when it rests mainly on competitors' blogs.

| # | Complaint | Where it shows up | Evidence | What to build |
|---|---|---|---|---|
| 1 | Paying for output that failed or could not be used | HeyGen: a voice switched language mid-clip, every retry was billed in full, and the company called it "variation rather than a failed generation" ([Trustpilot](https://www.trustpilot.com/review/heygen.com)). Similar reports for [Descript](https://www.trustpilot.com/review/descript.com), [Creatify](https://www.g2.com/products/creatify-labs-inc-creatify-ai/reviews?qs=pros-and-cons), [Arcads](https://www.trustpilot.com/review/arcads.ai), [VEED](https://www.trustpilot.com/review/veed.io) and Adobe's [Enhance Speech](https://community.adobe.com/bug-reports-728/enhance-speech-doesn-t-initialize-will-immediately-untoggle-but-will-consume-credits-1655018) | Strong | Offer a cheap preview first: a still frame, a low-resolution pass, one spoken line. Keep every paid take. With the user's own keys the provider decides what is billed, so log and show the real charge |
| 2 | No idea what a request will cost | Premiere 27: one user's balance fell from 4,000 to 1,301 credits in two sessions. A reply that appears to come from Adobe's team said an upfront estimate is "just not currently possible the way the technology works" ([thread](https://community.adobe.com/questions-734/premiere-pro-27-ai-assistant-credit-usage-is-completely-opaque-2-699-credits-gone-in-2-edits-1656919)). Premiere's separate generation tool does show an estimate first ([FAQ](https://helpx.adobe.com/premiere/desktop/edit-projects/edit-with-generative-ai/generative-media-tool-faq.html)) | Medium | Show a price range before running, a running total in the chat, and a hard cap per request and per month |
| 3 | Billing that is hard to stop | Charges after cancelling, or trials that became paid plans: [CapCut](https://www.trustpilot.com/review/www.capcut.com), [VEED](https://www.trustpilot.com/review/veed.io), [Creatify](https://www.trustpilot.com/review/creatify.ai), [Arcads](https://www.trustpilot.com/review/arcads.ai), [AdCreative.ai](https://www.trustpilot.com/review/adcreative.ai) | Strong | Run on the user's own API keys and sell no credits at launch. If plans come later: one-click cancel and a reminder before renewal |
| 4 | The paywall appears at export | CapCut users describe finishing an edit, then finding export blocked by a Pro prompt ([review roundup](https://cliptude.com/capcut-review/), [Trustpilot](https://www.trustpilot.com/review/www.capcut.com)) | Medium | Never block export. Mark anything paid before it is used |
| 5 | Clips start or end in the wrong place | Reviewers call OpusClip's picks hit or miss, and one says clips sometimes begin mid-thought ([G2](https://www.g2.com/products/opusclip/reviews)). CapCut can cut through a sentence or drop the setup for a punchline ([guide](https://capcut.guide/capcut-ai-clip-maker), [guide](https://editlogic.io/capcut-long-video-to-shorts/)) | Medium | Snap both ends to sentence edges. Check that the clip makes sense with no context. Show the lines just before and after, each with an extend button |
| 6 | Virality scores do not reliably predict views | One tester calls the score unproven ([Marc Andrews](https://marcandrews.com/opusclip-virality-score-what-it-measures/)). Small tests disagree ([PodTools](https://podtools.cc/opus-clip-viral-score-accuracy-test/), [ScaleReach](https://www.scalereach.ai/blog/opus-clip-review)) | Medium | Rank with reasons and one named weakness. Do not predict views until there is data from the user's own posts |
| 7 | The crop follows the wrong person | OpusClip crops that jump to the wrong speaker on panels and podcasts ([FrameOS](https://frameos.studio/blog/opusclip-review), [Forkoff](https://forkoff.xyz/blog/clipping/opusclip-review-deep-dive); both sell competing services) | Weak | Follow who is speaking, not who is biggest. One editable crop per shot. Stack two faces when both talk. Flag shots with three or more faces |
| 8 | The agent changes things nobody asked for | Descript's agent "makes unwanted changes that I have to undo" ([Trustpilot](https://www.trustpilot.com/review/descript.com)). Captions: edits unlike the request, and a chat that said it had updated the video when it had not ([App Store](https://apps.apple.com/us/app/captions-ai-edits-your-video/id1541407007?see-all=reviews&platform=iphone)) | Medium | Show a plan before large edits. Limit changes to the selection. After each run, read the timeline back and report what really changed |
| 9 | The agent cannot reach the real controls | Premiere users say its assistant can't keyframe ([request](https://community.adobe.com/feature-requests-730/make-premiere-27-ai-assistant-much-more-useful-1659330)) and sees audio effects only on a 0 to 1 scale ([forum](https://community.adobe.com/feature-requests-730)). Submagic's API can't edit captions or move B-roll ([Trustpilot](https://www.trustpilot.com/review/submagic.co)) | Medium | One command list for people and agent, in dB, seconds, frames and pixels. Let the agent measure loudness, overlap and framing before and after |
| 10 | It looks like AI | Arcads videos called "glitchy/not lip synced & clearly AI" ([Trustpilot](https://www.trustpilot.com/review/arcads.ai)). AdCreative.ai designs seen as repetitive ([Capterra](https://www.capterra.com/p/253052/AdCreativeai/reviews/)). Icon now sells ads that are "100% real" ([icon.com](https://icon.com/)). YouTube bars channels with too much template-based video from earning ([TechCrunch](https://techcrunch.com/2026/07/20/youtube-clarifies-policies-around-ai-slop-and-upsetting-videos/)) | Strong | Use real footage first and generated shots to fill gaps. Vary the idea, opening and proof, not just the headline. Warn when a batch looks too alike |
| 11 | The product is wrong | Meta's AI deformed a bicycle in an REI ad that ran for about a week ([PPC Land](https://ppc.land/reis-ai-bike-ad-fiasco-reveals-a-meta-auto-enrollment-setting-brands-missed/)). One Creatify user reported random logos ([Trustpilot](https://www.trustpilot.com/review/creatify.ai)), another a print pattern that changed between shots ([G2](https://www.g2.com/products/creatify-labs-inc-creatify-ai/reviews)). Reviews say Arcads' stock actors can't hold a product ([review](https://ugcdrop.com/blog/arcads-review)) | Medium | Put the real product photo over generated backgrounds. Compare logo, label text and color with the reference photo. A person approves every generated product shot |
| 12 | Little manual control once the AI is done | Limited editing is the top con for OpusClip ([G2](https://www.g2.com/products/opusclip/reviews?qs=pros-and-cons)). Riverside's editor lacks precision for complex work ([G2](https://www.g2.com/products/riverside-fm-riverside-fm/reviews)) | Medium | A full timeline under every AI result: trims, keyframes, layers, audio |
| 13 | Lost work and stuck jobs | Descript projects whose cuts disappeared ([Trustpilot](https://www.trustpilot.com/review/descript.com)). A Riverside app bug that showed "recording" for nearly an hour and saved nothing ([Trustpilot](https://www.trustpilot.com/review/riverside.com?page=6)). Submagic exports that get stuck ([Trustpilot](https://www.trustpilot.com/review/submagic.co)) | Medium | Save every command as it happens. Jobs keep the provider's id and resume after a restart. Never change or delete originals |
| 14 | Work is hard to take elsewhere | CapCut has no built-in timeline export to other editors, according to a converter vendor ([CutConvert](https://cutconvert.com/capcut/xml)); one [2025 blog](https://vediting.home.blog/2025/10/26/unlock-pro-workflows-with-capcuts-xml-support-2025-complete-guide/) disagrees. OpusClip offers XML downloads ([help page](https://help.opus.pro/docs/article/get-clips-faq-1)), reportedly on the Pro plan only | Medium | Export OTIO or XML with a folder of media and captions. List what will not carry over |
| 15 | Music and templates not cleared for ads | CapCut clears Commercial Sounds for CapCut, TikTok and TikTok for Business only ([license](https://www.capcut.com/clause/material-license-agreement)) | Strong | Store a license and allowed destinations for each asset. Check them against the export destination |
| 16 | Worry about who owns the footage | CapCut's terms raised concerns about broad rights to user content ([DPReview](https://www.dpreview.com/news/1239418455/capcut-video-editing-app-s-new-terms-spark-rights-concerns-we-asked-a-lawyer-for-guidance/)). CapCut disputes that reading ([CapCut](https://www.capcut.com/resource/about-capcut-terms-of-service)) | Medium | Keep files local. Say in one sentence what is sent where. No training on customer media |
| 17 | The platform changed the ad | REI had been enrolled by default in a Meta AI image setting ([PPC Land](https://ppc.land/reis-ai-bike-ad-fiasco-reveals-a-meta-auto-enrollment-setting-brands-missed/)). Other advertisers want to keep control ([Marketing Brew](https://www.marketingbrew.com/stories/2026/04/21/meta-ai-creative-tools-marketer-response)) | Strong | Show a checklist of platform AI settings to turn off. If ad upload is added later, send them as off by default |
| 18 | Captions need checking | VEED users still correct words and timing ([Capterra](https://www.capterra.com/p/193780/VEED/reviews/)). Descript users report audio, video and subtitles out of sync ([G2](https://www.g2.com/products/descript/reviews?qs=pros-and-cons)). Premiere users ask for a custom word list, and one says most errors come back marked as confident ([thread](https://community.adobe.com/feature-requests-730/transcript-including-custom-words-1326838), [thread](https://community.adobe.com/feature-requests-730/transcription-dictionary-and-correction-tools-1555734)) | Medium | A brand glossary first, because confidence marks miss errors. Then doubtful words underlined and one review pass. Tie each caption word to the transcript so edits cannot shift it |
| 19 | Basic detection got worse | Adobe lists less accurate pause and filler detection in Premiere 26.2 to 27.0 as a known issue ([Adobe](https://community.adobe.com/bug-reports-728/known-issue-inaccuracies-in-pause-and-filler-filtering-and-language-detection-in-premiere-26-2-26-5-27-0-1629693)) | Strong | Detect silence from the waveform, with a threshold people can see and tests that lock the result |
| 20 | Disclosure rules have arrived | New York has required a clear notice in ads with synthetic performers since June 9, 2026 ([Cooley](https://www.cooley.com/news/insight/2026/2026-01-29-new-york-enacts-synthetic-performer-disclosure-law-for-advertisements-including-those-using-generative-ai)). EU deepfake labeling has applied since August 2, 2026 ([Usercentrics](https://usercentrics.com/knowledge-hub/eu-ai-act-high-risk-delay-article-50-transparency-consent/)) | Strong | Flag synthetic people when they are generated. Ask for the market at export, add the notice, keep a record. Have a lawyer approve the wording |

## 4. The 25 that matter most

These rankings are my judgment as an editor, based on the evidence above.

### 4.1 Clips

| # | Capability | Why it ranks here |
|---|---|---|
| 1 | Word-accurate transcript with speaker names | Almost every other clip feature reads from it |
| 2 | Finding self-contained moments | The main reason people use these tools, and picks are still hit or miss |
| 3 | Sentence-safe start and end, with one-click extend | Fixes the most visible flaw in automatic clips |
| 4 | Vertical framing that follows the speaker, editable per shot | The wrong person in frame makes a clip unusable |
| 5 | Animated captions timed to each word | Expected in short-form. I found no built-in word highlight in Premiere |
| 6 | Strong opening line, cold open and on-screen headline | [TikTok's ad guide](https://ads.tiktok.com/business/en/guides/video-advertising-guide) says to hook viewers in the first 3 seconds |
| 7 | Silence and filler removal with one pacing control | One of the time-savers reviewers mention most |
| 8 | A real multitrack timeline underneath | Limited editing is OpusClip's top con |
| 9 | Editing by transcript | Among the most praised Descript features |
| 10 | An agent with a plan, a preview and one-step undo | Unasked changes are a repeated complaint about AI editors |
| 11 | Speech cleanup and steady loudness | Phone and podcast audio varies widely |
| 12 | Layouts: stack, split, picture-in-picture, screen plus face | Covers two-person and demo footage that a single crop cannot |
| 13 | Quick caption correction with a glossary | One wrong name makes a clip look careless. Premiere users are [asking for a word list](https://community.adobe.com/feature-requests-730/custom-terminology-integration-for-automatic-captions-1625441) |
| 14 | One video to many clips in a batch | This is where the hours are saved |
| 15 | Brand kit and saved recipes | Makes the tenth clip match the first |
| 16 | Safe zones for each platform | App buttons cover captions placed too low. Premiere users are still [asking for this](https://community.adobe.com/feature-requests-730/updated-safe-zones-in-premiere-for-social-media-1548939) |
| 17 | Automatic punch-ins and pattern interrupts | Keeps a static talking head moving |
| 18 | B-roll from the user's own footage, then stock | Covers cuts and shows what is being said |
| 19 | Music with ducking and beat-aware cuts | Lifts the energy without hiding speech |
| 20 | Ranking with reasons | Helps people choose; a bare score does not |
| 21 | Fast proxies and smooth playback | Hour-long sources are normal here |
| 22 | Batch export with platform presets and caption files | The last step, repeated for every clip |
| 23 | Timeline export to Premiere or Resolve | Lets professionals finish elsewhere, so they can say yes |
| 24 | Multicam sync and speaker switching | Essential for studio podcasts, unused by others |
| 25 | Titles, descriptions and publishing | Useful, but copying a file across works at launch |

### 4.2 Ads

| # | Capability | Why it ranks here |
|---|---|---|
| 1 | Product intake: page, images, claims, offer, reviews | Every script and claim depends on true facts |
| 2 | Clean product cut-outs that keep the real pixels | A wrong product breaks trust, as REI's ad showed |
| 3 | Angle and hook generator based on the product | The idea matters more than the edit |
| 4 | Variant matrix: hooks, bodies, calls to action | Testing volume is the reason to automate |
| 5 | Swappable hook, body and call-to-action sections | Makes the matrix possible, and results readable |
| 6 | Assembly from real footage, matched to the script | Real footage avoids the "looks like AI" problem |
| 7 | Manual timeline for taking over at any point | Finishing touches still need a person |
| 8 | Captions and on-screen text in brand style | An older [Meta post](https://www.facebook.com/business/news/updated-features-for-video-ads) says most video ads in the mobile feed are viewed without sound |
| 9 | Voiceover: record, generate, or clone with consent | A new hook usually needs a new line |
| 10 | Image-to-video and product scenes | Fills missing shots from one good photo |
| 11 | Call-to-action, offer and end-card templates | Every ad needs one |
| 12 | 9:16, 4:5, 1:1 and 16:9 from one edit | Each placement wants its own shape |
| 13 | Cut-downs to 30, 15 and 6 seconds | Standard deliverables. [Adobe's beta FAQ](https://helpx.adobe.com/my_en/premiere/desktop/premiere-ai-assistant/assistant-faq.html) said its assistant could not make them yet |
| 14 | Safe-zone and spec check before export | [Meta reports](https://www.facebook.com/business/ads/facebook-instagram-reels-ads) 34.5% lower cost per result on Reels for 9:16 video with sound and clear safe zones, compared with image ads |
| 15 | Brand kit | Keeps a large batch on brand |
| 16 | Price shown first, spending cap, own keys | Answers the complaint I saw most |
| 17 | Generation queue, take comparison, honest billing log | Failed and discarded shots are normal, and people resent paying for them |
| 18 | License record for every asset | Paid use needs rights that personal use does not |
| 19 | AI disclosure flag and provenance record | Now a legal matter in New York and the EU |
| 20 | Naming rules and batch export | Links results back to the hook that caused them |
| 21 | Ducking, loudness and sound effects | Makes an ad sound finished |
| 22 | Product accuracy check on generated shots | Catches wrong labels, logos and colors before buyers do |
| 23 | AI presenters | Useful for testing, but reviews are mixed and disclosure applies |
| 24 | Results feedback by hook and angle | Very valuable once ads are running |
| 25 | Review links and approval | Needed for client work, less so for in-house teams |

## 5. Sources

Every link came from my own searches on December 22, 2026, and was read through the search tool's summary of the page. The label says what I used it for.

### Adobe Premiere

- **Versions and releases:** [release notes](https://helpx.adobe.com/premiere/desktop/whats-new/release-notes.html), [what's new](https://helpx.adobe.com/premiere/desktop/whats-new/whats-new.html), [27.0](https://community.adobe.com/announcements-727/welcome-to-adobe-premiere-27-0-1655028), [beta forum](https://community.adobe.com/premiere-beta-731), [26.5](https://community.adobe.com/announcements-727/what-s-new-in-adobe-premiere-26-5-september-2026-1641187), [26.3](https://community.adobe.com/announcements-727/what-s-new-in-adobe-premiere-26-3-june-2026-1628369), [26.2](https://community.adobe.com/announcements-727/welcome-to-premiere-26-2-1557825), [26.0 (PetaPixel)](https://petapixel.com/2026/01/20/rebranded-adobe-premiere-26-arrives-with-one-click-object-tracking), [27.0 overview (No Film School)](https://nofilmschool.com/adobe-premiere-update-27-0), [27.0.1 listing (TechSpot)](https://www.techspot.com/downloads/6046-adobe-premiere-pro-creative-cloud.html)
- **AI Assistant:** [overview](https://helpx.adobe.com/premiere/desktop/premiere-ai-assistant/overview.html), [FAQ](https://helpx.adobe.com/premiere/desktop/premiere-ai-assistant/assistant-faq.html), [beta FAQ](https://helpx.adobe.com/my_en/premiere/desktop/premiere-ai-assistant/assistant-faq.html), [public beta post](https://community.adobe.com/announcements-727/meet-your-new-assistant-editor-ai-assistant-in-premiere-pro-is-now-in-public-beta-1629317), [ProVideo Coalition](https://www.provideocoalition.com/premiere-ai-assistant/), [audio effects bug](https://community.adobe.com/bug-reports-733/audio-effects-using-ai-assistant-bug-1630531), [request for more control](https://community.adobe.com/feature-requests-730/make-premiere-27-ai-assistant-much-more-useful-1659330), [feature request forum](https://community.adobe.com/feature-requests-730)
- **Credits and cost:** [generative credits FAQ](https://helpx.adobe.com/creative-cloud/apps/generative-ai/generative-credits-faq.html), [plans](https://www.adobe.com/creativecloud/pro/plans.html), [assistant uses plan credits](https://community.adobe.com/announcements-732/premiere-ai-assistant-now-uses-firefly-credits-from-your-plan-1654584), [2,699 credits thread](https://community.adobe.com/questions-734/premiere-pro-27-ai-assistant-credit-usage-is-completely-opaque-2-699-credits-gone-in-2-edits-1656919), [beta usage limits](https://community.adobe.com/bug-reports-733/premiere-ai-assistant-beta-usage-limits-are-too-low-for-meaningful-real-world-testing-1637110), [Enhance Speech credit bug](https://community.adobe.com/bug-reports-728/enhance-speech-doesn-t-initialize-will-immediately-untoggle-but-will-consume-credits-1655018)
- **Generative tools:** [Generative Media Tool](https://helpx.adobe.com/premiere/desktop/edit-projects/edit-with-generative-ai/generative-media-tool-overview.html), [its FAQ](https://helpx.adobe.com/premiere/desktop/edit-projects/edit-with-generative-ai/generative-media-tool-faq.html), [Generative Extend FAQ](https://helpx.adobe.com/premiere/desktop/edit-projects/edit-with-generative-ai/generative-extend-faq.html), [Generative Remove](https://helpx.adobe.com/ph_fil/premiere/desktop/edit-projects/edit-with-generative-ai/generative-remove.html), [January 2026 post](https://blog.adobe.com/en/publish/2026/01/20/new-ai-powered-video-editing-tools-premiere-major-motion-design-upgrades-after-effects), [September 2026 post](https://blog.adobe.com/en/publish/2026/09/08/generate-create-directly-in-your-timeline-with-new-ai-powered-innovations-in-premiere-after-effects), [November 2026 post](https://blog.adobe.com/en/publish/2026/11/10/explore-new-ways-create-across-creative-cloud-adobe-firefly-while-advancing-craft-precision-choice-control), [Firefly speech](https://helpx.adobe.com/firefly/web/work-with-audio-and-video/work-with-audio/generate-speech-from-text.html), [Firefly video translation](https://helpx.adobe.com/firefly/web/work-with-audio-and-video/work-with-video/translate-video.html), [Firefly first drafts (TechCrunch)](https://techcrunch.com/2026/02/25/adobe-fireflys-video-editor-can-now-automatically-create-a-first-draft-from-footage)
- **Transcript editing:** [overview](https://helpx.adobe.com/premiere/desktop/edit-projects/edit-video-using-text-based-editing/overview-of-text-based-editing.html), [pauses and fillers](https://helpx.adobe.com/premiere/desktop/edit-projects/edit-video-using-text-based-editing/detect-and-delete-pauses-in-transcripts.html), [known detection issue](https://community.adobe.com/bug-reports-728/known-issue-inaccuracies-in-pause-and-filler-filtering-and-language-detection-in-premiere-26-2-26-5-27-0-1629693), [Paper Edit](https://helpx.adobe.com/premiere/desktop/edit-projects/edit-video-using-text-based-editing/create-a-sequence-with-paper-edit.html)
- **Captions and titles:** [single-word captions](https://helpx.adobe.com/premiere/desktop/add-text-images/insert-captions/create-single-word-captions.html), [word-highlight request](https://community.adobe.com/feature-requests-730/automatic-animated-subtitles-with-word-highlighting-in-sync-with-speech-1328580), [caption tool request](https://community.adobe.com/feature-requests-730/modern-caption-tool-1628248), [glossary request, May 2026](https://community.adobe.com/feature-requests-730/custom-terminology-integration-for-automatic-captions-1625441), [dictionary request, June 2026](https://community.adobe.com/feature-requests-730/transcription-dictionary-premiere-pro-1625989), [custom words thread](https://community.adobe.com/feature-requests-730/transcript-including-custom-words-1326838), [dictionary and correction request](https://community.adobe.com/feature-requests-730/transcription-dictionary-and-correction-tools-1555734), [low-confidence words bug](https://community.adobe.com/t5/premiere-pro-bugs/low-confidence-words-not-showing-up-in-transcription/idi-p/15321307), [censored words](https://www.adobe.com/learn/premiere-pro/web/text-based-editing-censor-effect), [transcription test (ProVideo Coalition)](https://www.provideocoalition.com/transcription-shootout-davinci-resolve-descript-fcp-flexclip-premiere-pro/), [caption translation](https://blog.adobe.com/en/publish/2025/04/02/introducing-new-ai-powered-features-workflow-enhancements-premiere-pro-after-effects), [caption export](https://helpx.adobe.com/premiere/desktop/render-and-export/export-files/export-caption-tracks.html), [responsive graphics](https://helpx.adobe.com/premiere/desktop/add-text-images/insert-images-and-graphics/create-responsive-graphics.html), [graphics templates](https://helpx.adobe.com/premiere/desktop/add-text-images/use-motion-graphics-templates/about-motion-graphics-templates.html), [data-driven templates](https://helpx.adobe.com/premiere-pro/using/data-driven-motion-graphics-templates.html), [social safe-zone request](https://community.adobe.com/feature-requests-730/updated-safe-zones-in-premiere-for-social-media-1548939), [safe-zone overlay request](https://community.adobe.com/feature-requests-730/overlays-for-social-media-safe-zone-rule-of-thirds-golden-ratio-like-lightroom-1642302)
- **Audio:** [ducking](https://helpx.adobe.com/premiere/desktop/add-audio-effects/adjust-volume-and-levels/automatically-duck-audio.html), [loudness match](https://helpx.adobe.com/premiere/desktop/add-audio-effects/adjust-volume-and-levels/auto-match-audio-loudness.html), [Enhance Speech](https://helpx.adobe.com/premiere/desktop/add-audio-effects/adjust-volume-and-levels/enhance-speech.html), [Enhance Audio](https://community.adobe.com/announcements-732/available-now-in-27-0-enhance-audio-in-premiere-1640126), [Remix](https://helpx.adobe.com/premiere/desktop/add-audio-effects/apply-audio-effects/remix-audio-in-premiere.html), [effects](https://helpx.adobe.com/premiere/desktop/add-audio-effects/apply-audio-effects/audio-effects-library.html), [beat detection, iPhone only](https://helpx.adobe.com/premiere/mobile/audio-editing/use-beat-detection-for-music-synced-edits.html), [beat detection request, desktop](https://community.adobe.com/feature-requests-730/automatic-beat-detection-1327440), [one-sided sound thread](https://community.adobe.com/t5/premiere-pro-discussions/left-audio-only-in-timeline-but-both-left-and-right-audio-in-source-help/m-p/15393604)
- **Color, effects and speed:** [Color Mode](https://helpx.adobe.com/premiere/desktop/correct-color/color-mode-fundamentals/color-mode-basics.html), [Color Mode announcement](https://community.adobe.com/announcements-727/new-in-adobe-premiere-27-0-meet-color-mode-1655034), [Lumetri changes](https://helpx.adobe.com/premiere/desktop/correct-color/color-mode-fundamentals/lumetri-color.html), [HSL Secondary](https://helpx.adobe.com/premiere/desktop/correct-color/add-color-effects/correct-color-using-hsl-secondary-controls.html), [Lumetri looks](https://helpx.adobe.com/premiere/desktop/correct-color/work-with-luts/apply-lumetri-looks.html), [effect changes in 27.0](https://helpx.adobe.com/premiere/desktop/add-video-effects/effects-and-transitions-library/list-of-effects-and-transitions.html), [transitions](https://helpx.adobe.com/premiere/desktop/add-video-effects/effects-and-transitions-library/list-of-video-transitions.html), [Film Impact effects](https://digitalproduction.com/2025/09/09/premiere-pro-gains-90-film-impact-effects-plug-in-now-built-in/), [time remapping](https://helpx.adobe.com/premiere/desktop/edit-projects/change-clip-speed/change-clip-speed-and-duration-using-time-remapping.html), [frame interpolation](https://helpx.adobe.com/premiere/desktop/edit-projects/change-clip-speed/apply-time-interpolation-methods-to-adjust-clip-speed.html), [noise reduction request](https://community.adobe.com/feature-requests-730/solve-video-noise-grain-problem-1621276), [upscaling request](https://community.adobe.com/feature-requests-730/ai-upscale-premiere-pro-1326821)
- **Editing tools:** [tools panel](https://helpx.adobe.com/premiere/desktop/get-started/tour-the-workspace/tools-panel-and-options-panel.html), [trim mode](https://helpx.adobe.com/premiere-pro/using/trim-mode-editing.html), [source in and out](https://helpx.adobe.com/premiere/desktop/get-started/source-and-program-monitor-adjustments/set-in-and-out-points-in-the-source-monitor.html), [source patching](https://helpx.adobe.com/premiere-pro/using/source-patching-track-targetting.html), [track lock](https://helpx.adobe.com/premiere-pro-next/edit-project/change-clip-sequence/track-lock-to-prevent-changes.html), [adjustment layers](https://helpx.adobe.com/uk/premiere-pro/using/help-tutorials-adjustment-layers.html), [multicam setup](https://helpx.adobe.com/premiere/desktop/edit-projects/set-up-multi-camera-sequences-for-editing/create-a-multi-camera-source-sequence.html), [multicam editing](https://helpx.adobe.com/premiere/desktop/edit-projects/set-up-multi-camera-sequences-for-editing/create-and-edit-a-multi-camera-target-sequence.html), [speaker switching request](https://community.adobe.com/feature-requests-730/it-would-be-great-if-premiere-pro-had-a-built-in-ai-multicam-feature-that-automatically-cuts-between-camera-angles-based-on-who-is-speaking-instead-of-relying-on-third-party-plugins-like-autopod-1546778), [Scene Edit Detection](https://helpx.adobe.com/premiere/desktop/edit-projects/change-clip-sequence/detect-edit-points-using-scene-edit-detection.html), [Auto Reframe](https://helpx.adobe.com/premiere/desktop/add-video-effects/commonly-used-effects/add-auto-reframe-effect-to-a-sequence.html)
- **Media, export and teamwork:** [media search](https://helpx.adobe.com/premiere/desktop/organize-media/file-organization/search-for-media-using-ai-powered-media-intelligence.html), [media search FAQ](https://helpx.adobe.com/premiere/desktop/organize-media/file-organization/media-intelligence-and-search-panel.html), [proxies](https://helpx.adobe.com/premiere/desktop/organize-media/ingest-proxy-workflow/create-proxies.html), [relinking](https://helpx.adobe.com/premiere/desktop/organize-media/file-organization/locate-and-link-offline-files.html), [OTIO](https://community.adobe.com/announcements-732/now-released-otio-import-and-export-311699), [social export](https://helpx.adobe.com/premiere/desktop/render-and-export/export-files/export-videos-for-social-media-channels.html), [Frame.io](https://helpx.adobe.com/premiere/desktop/collaborate-with-others/share-for-review-using-frame-io/about-frameio.html), [Team Projects](https://helpx.adobe.com/premiere/desktop/collaborate-with-others/collaborate-using-team-projects/about-team-projects.html)
- **Outside agents, mobile, reviews:** [MCP plans (RedShark)](https://www.redsharknews.com/adobe-max-2026-premiere-color-mode-mcp), [MCP plans (LensVid)](https://lensvid.com/gear/new-products/adobe-max-creative-agent-reaches-premiere-and-illustrator-and-third-party-ai-agents-get-local-access-in-2027/), [MCP plans (TechCrunch)](https://techcrunch.com/2026/11/10/adobe-adds-more-ai-to-its-products-and-launches-an-mcp/), [Android app (DPReview)](https://www.dpreview.com/news/adobe-finally-brings-its-premiere-editing-software-to-android-and-its-still-free/), [G2](https://www.g2.com/products/adobe-premiere-pro/reviews)
- **Shortcuts:** [Adobe, current page](https://helpx.adobe.com/premiere/desktop/get-started/keyboard-shortcuts/default-keyboard-shortcuts.html), [Adobe, older page](https://helpx.adobe.com/mena_en/premiere-pro/using/keyboard-shortcuts.html), [Adobe, older default set](https://helpx.adobe.com/au/premiere-pro/using/default-keyboard-shortcuts.chromeless.html), [Hotkeypedia](https://hotkeypedia.com/premiere-pro/), [Evercast](https://www.evercast.us/blog/premiere-pro-shortcuts), [Noble Desktop](https://www.nobledesktop.com/shortcuts/premiere/pc), [Editors Keys](https://www.editorskeys.com/blogs/news/premiere-pro-keyboard-shortcuts-pdf-cheat-sheet), [KeyCut](https://getkeycut.com/premiere-pro/keyboard-shortcuts/), [Academy Class](https://academyclass.com/blog/premiere-pro-keyboard-shortcuts-cheat-sheet/), [FilmDaft](https://filmdaft.com/premiere-pro-keyboard-shortcuts-pc-mac/), [Shortcut Tools](https://shortcut-tools.com/en/shortcuts/premiere/), [MASV multicam guide](https://masv.io/blog/multicam-editing-premiere)

### DaVinci Resolve

- **Versions and releases:** [21.2.2 (Newsshooter)](https://www.newsshooter.com/2026/12/14/blackmagic-design-davinci-resolve-21-2-2/), [21.2.2 (Blackmagic forum)](https://forum.blackmagicdesign.com/viewtopic.php?f=21&t=242299), [21.2.1 (Blackmagic forum)](https://forum.blackmagicdesign.com/viewtopic.php?f=21&t=242039), [21.2 (Newsshooter)](https://www.newsshooter.com/2026/11/04/blackmagic-design-davinci-resolve-21-2/), [21.2 (CineD)](https://www.cined.com/davinci-resolve-21-2-released-proled-xdr-touch-support-gen-6-color-science-luts-up-to-5x-faster-rendering-on-m5-pro-and-m5-max/), [21.1](https://www.blackmagicdesign.com/media/partial/release/20260908-03), [21.1 (RedShark)](https://www.redsharknews.com/davinci-resolve-21.1-new-features-release), [21.1.1 (RedShark)](https://www.redsharknews.com/davinci-resolve-21-1-1-whats-new), [21](https://www.blackmagicdesign.com/media/partial/release/20260414-01), [21 final (Newsshooter)](https://www.newsshooter.com/2026/06/02/davinci-resolve-21-final-release/), [release notes summary](https://www.blackmagicdesign.com/support/partial/llm-release-notes-summary)
- **What each version added:** [what's new page](https://www.blackmagicdesign.com/products/davinciresolve/whatsnew), [21 guide](https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_21_New_Features_Guide.pdf), [20.2 guide](https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_20.2_New_Features_Guide.pdf?_v=1757487611000), [20 guide](https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_20_New_Features_Guide.pdf), [20 announcement](https://www.blackmagicdesign.com/media/release/20250404-02), [19 guide](https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_19_New_Features_Guide.pdf), [18.5 guide](https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_18.5_New_Features_Guide.pdf)
- **Free against Studio:** [Studio feature sheet](https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_Studio_21_Features.pdf), [Studio page](https://www.blackmagicdesign.com/products/davinciresolve/studio), [free or Studio breakdown](https://davinciresolveclub.com/davinci-resolve-21-ai-tools/), [text to speech](https://davinciresolveclub.com/davinci-resolve-text-to-speech/), [background and remote rendering](https://davinciresolveclub.com/davinci-resolve-remote-rendering/), [AI features in 20 (Larry Jordan)](https://larryjordan.com/articles/ai-powered-features-in-davinci-resolve-20/)
- **By area:** [editing](https://www.blackmagicdesign.com/products/davinciresolve/edit), [audio](https://www.blackmagicdesign.com/products/davinciresolve/fairlight), [media](https://www.blackmagicdesign.com/products/davinciresolve/media), [teamwork](https://www.blackmagicdesign.com/products/davinciresolve/collaboration), [color guide](https://documents.blackmagicdesign.com/UserManuals/DaVinci-Resolve-18-Colorist-Guide.pdf), [supported codecs](https://documents.blackmagicdesign.com/SupportNotes/DaVinci_Resolve_21_Supported_Codec_List.pdf)
- **Outside agents and reviews:** [MCP setup (Eddie)](https://www.heyeddie.ai/learn/eddie/claude-chatgpt-davinci-resolve), [MCP overview (ExplainX)](https://explainx.ai/blog/davinci-resolve-21-1-mcp-server-ai-agents-2026), [hands-on (Primal Video)](https://primalvideo.com/guides/davinci-resolve-ai-assistance/), [TechRadar review](https://www.techradar.com/pro/software-services/davinci-resolve-studio-21-video-editing-software-review)

### CapCut and Pippit

- **News:** [2026 updates (Pixflow)](https://pixflow.net/blog/capcut-2026-update/), [CapCut World](https://www.capcut.com/newsroom/capcut-world-singapore), [prompt-based edits](https://superpowerdaily.com/posts/capcut-introduces-prompt-based-video-edits-with-a-chatgpt-plugin-to-follow), [Pippit](https://www.pippit.ai/business/newsroom/capcut-commerce-pro-rebrands-to-pippit)
- **Reviews:** [Trustpilot](https://www.trustpilot.com/review/www.capcut.com), [Cliptude](https://cliptude.com/capcut-review/), [CheckThat](https://checkthat.ai/brands/capcut/reviews)
- **Terms and licenses:** [terms](https://www.capcut.com/clause/terms-of-service), [materials license](https://www.capcut.com/clause/material-license-agreement), [trust center](https://www.capcut.com/trust/legal), [rights concerns (DPReview)](https://www.dpreview.com/news/1239418455/capcut-video-editing-app-s-new-terms-spark-rights-concerns-we-asked-a-lawyer-for-guidance/), [CapCut's reply](https://www.capcut.com/resource/about-capcut-terms-of-service)
- **Long video to shorts:** [CapCut Guide](https://capcutguide.com/capcut-long-video-to-shorts/), [AI clip maker guide](https://capcut.guide/capcut-ai-clip-maker), [EditLogic](https://editlogic.io/capcut-long-video-to-shorts/), [auto reframe](https://capcutguide.com/capcut-auto-reframe/), [horizontal to vertical](https://www.capcut.com/resource/how-to-make-a-horizontal-video-vertical)
- **Features, from CapCut's own pages:** [desktop tutorial](https://www.capcut.com/resource/capcut-desktop-tutorial), [general guide](https://www.capcut.com/resource/how-to-use-capcut), [transcript editing](https://www.capcut.com/tools/video-transcript-editing), [filler words](https://www.capcut.com/tools/filler-words), [background removal](https://www.capcut.com/resource/how-to-remove-background-in-capcut), [green screen](https://www.capcut.com/resource/how-to-remove-green-screen-in-capcut), [object removal](https://www.capcut.com/create/ai-object-remover), [face blur](https://www.capcut.com/resource/blur-face-in-video), [speed ramps](https://www.capcut.com/resource/how-to-do-velocity-on-capcut), [speed](https://www.capcut.com/resource/how-to-speed-up-a-video), [optical flow](https://www.capcut.com/resource/optical-flow-in-capcut), [filters](https://www.capcut.com/resource/capcut-filter), [enhancement](https://www.capcut.com/resource/ai-enhance-video), [eye contact](https://www.capcut.com/tools/ai-eye-contact), [lip sync](https://www.capcut.com/tools/lip-sync), [overdub](https://www.capcut.com/tools/overdub-audio-with-ai), [loudness](https://www.capcut.com/resource/normalize-audio-across-multiple-clips-recorded-at-different-levels), [multicam](https://www.capcut.com/resource/multicam-editing)
- **Features, from others:** [multicam tools compared](https://loopdesk.ai/blog/automatic-multicam-editing-tools), [multicam in CapCut](https://ponder.ai/blog/sync-multicam-capcut), [no XML export](https://cutconvert.com/capcut/xml), [XML export claimed](https://vediting.home.blog/2025/10/26/unlock-pro-workflows-with-capcuts-xml-support-2025-complete-guide/), [shortcuts](https://editlogic.io/capcut-keyboard-shortcuts-pc/), [CapCut for teams](https://professionalstoolkit.com/articles/capcut-for-teams)

### Other clip and transcript tools

- **OpusClip:** [Trustpilot](https://www.trustpilot.com/review/opus.pro), [G2](https://www.g2.com/products/opusclip/reviews), [G2 pros and cons](https://www.g2.com/products/opusclip/reviews?qs=pros-and-cons), [results page help](https://help.opus.pro/docs/article/get-clips-faq-1), [layouts](https://help.opus.pro/docs/article/layout-and-reframing), [B-roll](https://help.opus.pro/docs/article/ai-broll), [recipes](https://help.opus.pro/docs/article/how-to-use-recipes), [pricing](https://www.opus.pro/pricing), [pricing (quso)](https://quso.ai/blog/opus-clip-pricing), [4.0 review](https://promptlyreviewed.com/opusclip-4-0-review/), [4.0 news](https://aifind.info/news/opusclip-4-0-auto-edit-launch-2026), [AI Alleyway review](https://aialleyway.com/opusclip-review/), [FrameOS review](https://frameos.studio/blog/opusclip-review), [Forkoff review](https://forkoff.xyz/blog/clipping/opusclip-review-deep-dive)
- **Virality score tests:** [Marc Andrews](https://marcandrews.com/opusclip-virality-score-what-it-measures/), [PodTools](https://podtools.cc/opus-clip-viral-score-accuracy-test/), [ScaleReach](https://www.scalereach.ai/blog/opus-clip-review)
- **Descript:** [Trustpilot](https://www.trustpilot.com/review/descript.com), [G2 pros and cons](https://www.g2.com/products/descript/reviews?qs=pros-and-cons), [G2 pricing](https://www.g2.com/products/descript/pricing), [Hackceleration review](https://hackceleration.com/labs/review/descript), [Blogging Titan review](https://bloggingtitan.com/blogging-tools/descript-review/), [retakes](https://www.descript.com/ai/remove-retakes), [multicam](https://www.descript.com/ai/automatic-multicam), [eye contact](https://www.descript.com/eye-contact), [word gaps](https://help.descript.com/hc/en-us/articles/10164807277453-Adjusting-word-gaps-in-bulk), [Regenerate](https://help.descript.com/hc/en-us/articles/13832955606413-Use-Regenerate-to-change-what-was-said), [dubbing](https://help.descript.com/hc/en-us/articles/37194900295821-Dub-speech-to-add-translated-voiceover)
- **Captions (Mirage):** [App Store reviews](https://apps.apple.com/us/app/captions-ai-edits-your-video/id1541407007?see-all=reviews&platform=iphone), [TechCrunch](https://techcrunch.com/2026/03/24/mirage-raises-75m-to-continue-building-models-for-its-ai-video-editing-app-captions/), [Kompozy review](https://kompozy.io/reviews/captions-ai)
- **Submagic:** [Trustpilot](https://www.trustpilot.com/review/submagic.co), [TechPilot review](https://techpilot.ai/tools/submagic/), [Hokai review](https://hokai.io/hub/tools/submagic), [product page](https://www.submagic.co/), [how-to guide](https://care.submagic.co/en/article/how-to-use-submagic-step-by-step-guide-pafx7o/)
- **Riverside:** [Trustpilot, page 6](https://www.trustpilot.com/review/riverside.com?page=6), [G2](https://www.g2.com/products/riverside-fm-riverside-fm/reviews), [agents page](https://riverside.com/agents), [agents (Forbes)](https://www.forbes.com/sites/marksparrow/2026/10/26/riverside-agents-are-a-new-team-for-ai-production-of-podcasts/), [approvals and prices (OpenTools)](https://opentools.ai/news/riverside-ai-agents-producer-editor-clipper-marketer-approval-credits), [Profit Sanity review](https://profitsanity.com/riverside-agents-4-ai-agents-that-edit-your-videos-honest-2026-review/)
- **VEED:** [Trustpilot](https://www.trustpilot.com/review/veed.io), [Capterra](https://www.capterra.com/p/193780/VEED/reviews/), [G2 pros and cons](https://www.g2.com/products/veed/reviews?qs=pros-and-cons), [Fabric H3](https://www.veed.io/newsroom/fabric-h3-is-now-live-veed-api), [AI agent (Muzer)](https://muzer.ai/company/veed)
- **Agents compared:** [ChatCut](https://chatcut.io/blog/ai-video-agents)

### Ad tools

- **Creatify:** [Trustpilot](https://www.trustpilot.com/review/creatify.ai), [G2](https://www.g2.com/products/creatify-labs-inc-creatify-ai/reviews), [G2 pros and cons](https://www.g2.com/products/creatify-labs-inc-creatify-ai/reviews?qs=pros-and-cons), [Capterra](https://www.capterra.com/p/10020139/Creatify/), [pricing (Solid Labs)](https://www.solidlabs.com/blog/creatify-pricing), [Zeely review](https://zeely.ai/blog/creatify-ai-review/)
- **Arcads:** [Trustpilot](https://www.trustpilot.com/review/arcads.ai), [UGCDrop review](https://ugcdrop.com/blog/arcads-review), [AI Tools Police review](https://aitoolspolice.com/reviews/arcads/), [pricing (ToolProven)](https://toolproven.com/blog/arcads-pricing)
- **HeyGen:** [Trustpilot](https://www.trustpilot.com/review/heygen.com), [Capterra](https://www.capterra.com/p/10015133/HeyGen/reviews/), [G2 comparison](https://www.g2.com/compare/creatify-labs-inc-creatify-ai-vs-heygen), [pricing (Camclo3D)](https://camclo3d.com/blog/heygen-pricing-credits-explained), [pricing (Solid Labs)](https://www.solidlabs.com/blog/heygen-pricing)
- **AdCreative.ai:** [Trustpilot](https://www.trustpilot.com/review/adcreative.ai), [Capterra](https://www.capterra.com/p/253052/AdCreativeai/reviews/), [G2](https://www.g2.com/products/adcreative-ai/reviews), [Hackceleration review](https://hackceleration.com/labs/review/adcreativeai)
- **Icon:** [site](https://icon.com/), [pricing](https://icon.com/pricing), [ShutterGen teardown](https://shuttergen.com/research/icon-ai-teardown), [CTOL report](https://www.ctol.digital/news/icon-com-12m-domain-human-ads-ai-startup-collapse-investors-2026/), [Lapis account](https://www.trylapis.com/resources/icon-alternatives-ai-ads)
- **Meta:** [AI ad creation (Marketing Brew)](https://www.marketingbrew.com/stories/2026/04/07/meta-ai-ad-creation), [marketers respond (Marketing Brew)](https://www.marketingbrew.com/stories/2026/04/21/meta-ai-creative-tools-marketer-response), [REI case (PPC Land)](https://ppc.land/reis-ai-bike-ad-fiasco-reveals-a-meta-auto-enrollment-setting-brands-missed/), [liability terms (PPC Land)](https://ppc.land/meta-makes-advertisers-solely-responsible-for-its-ai-ad-edits-from-oct-30/), [ads pulled (Adweek)](https://milled.com/adweek.com/advertisers-pull-meta-ads-that-had-unwanted-ai-glow-ups-YYzqU_-DmOfiMYNQ), [Advantage+ settings guide](https://adtestbench.com/guides/meta-advantage-plus-creative/), [AI ad terms guide](https://adtestbench.com/guides/meta-generative-ai-ad-terms/)
- **TikTok and Google:** [Symphony](https://ads.tiktok.com/creative/creativestudio/home/en), [Symphony changes (PPC Land)](https://ppc.land/tiktok-symphony-gets-dreamina-seedance-2-0-what-changes-for-advertisers/), [Smart Split](https://www.tiktok.com/creator-academy/article/smart-split), [Smart Split launch](https://newsroom.tiktok.com/new-ai-powered-tools-to-make-it-easier-to-create-and-share-on-tiktok?lang=en), [Smart Split explained](https://exemplary.ai/blog/tiktok-smart-split), [Veo in Google Ads](https://business.google.com/en-all/accelerate/announcements/veo-google-ads/)

### Platform rules, law and performance

- **Placement and creative advice:** [Reels ads](https://www.facebook.com/business/ads/facebook-instagram-reels-ads), [Reels specs](https://www.facebook.com/business/ads-guide/update/image/instagram-reels), [Meta on sound and captions](https://www.facebook.com/business/news/updated-features-for-video-ads), [Shorts specs](https://support.google.com/google-ads/answer/16041697?hl=en), [Shorts safe area](https://business.google.com/us/ad-solutions/youtube-ads/shorts-ads/), [TikTok in-feed specs](https://ads.tiktok.com/resources/help/article/tiktok-auction-in-feed-ads?redirected=1), [TikTok ad guide](https://ads.tiktok.com/business/en/guides/video-advertising-guide)
- **Loudness:** [Audio2Time](https://www.audio2time.com/audio-loudness-standards/), [SoundVeo](https://www.soundveo.com/blog/loudness-levels-youtube-tiktok-podcasts/)
- **Publishing by API:** [TikTok guidelines](https://developers.tiktok.com/docs/en/content-sharing-guidelines), [TikTok direct post](https://developers.tiktok.com/docs/en/content-posting-api-reference-direct-post), [YouTube revision history](https://developers.google.com/youtube/data/revision_history), [YouTube audits](https://developers.google.com/youtube/data/guides/quota_and_compliance_audits), [Instagram publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing), [Instagram platform](https://developers.facebook.com/documentation/instagram-platform/overview)
- **Originality rules:** [Facebook, 2026](https://creators.facebook.com/blog/supporting-original-content-on-facebook), [Meta announcement, 2026](https://about.fb.com/news/2026/03/rewarding-original-creators-on-facebook/), [Facebook, earlier](https://creators.facebook.com/blog/combating-unoriginal-content), [YouTube (TechCrunch)](https://techcrunch.com/2026/07/20/youtube-clarifies-policies-around-ai-slop-and-upsetting-videos/)
- **Disclosure law:** [New York (Cooley)](https://www.cooley.com/news/insight/2026/2026-01-29-new-york-enacts-synthetic-performer-disclosure-law-for-advertisements-including-those-using-generative-ai), [New York (Kelley Drye)](https://www.kelleydrye.com/viewpoints/blogs/ad-law-access/ny-synthetic-performer-law-goes-into-effect), [EU (Usercentrics)](https://usercentrics.com/knowledge-hub/eu-ai-act-high-risk-delay-article-50-transparency-consent/), [EU (Gibson Dunn)](https://www.gibsondunn.com/eu-ai-act-omnibus-agreement-postponed-high-risk-deadlines-and-other-key-changes/), [US reviews rule (Deynix)](https://www.deynix.com/news/ftc-fake-review-rule-ai-testimonials)
- **AI against human ads:** [Taboola study release](https://finviz.com/news/289935/new-study-ai-ads-match-human-creative-in-major-report-from-columbia-university-harvard-university-technical-university-of-munich-and-carnegie-mellon-university-taboola-data-shows-ai-wins-by-appearing-authentically-human-and-prioritizing-visual-trust-signals), [evidence review (AdTestBench)](https://adtestbench.com/guides/ai-ugc-vs-human-ugc/), [evidence review (Addogs)](https://www.addogs.ai/blog/ai-generated-ads), [Segwise](https://segwise.ai/blog/ai-ugc-vs-human-ugc-meta-ads-roas-2026)

## Appendix A. Outside rules and findings behind some choices

Placement sizes, safe zones and ad policy are covered in more depth in `04-marketing.md`, in this folder. This table holds only what is not there. Not legal advice. "Official" means the platform's own page, read through a search summary.

| Item | What it says | Source type |
|---|---|---|
| Posting to TikTok by API | Apps that have not passed TikTok's audit can post privately only, for up to 5 users a day. Tools made only for a team's own accounts are listed as not acceptable ([guidelines](https://developers.tiktok.com/docs/en/content-sharing-guidelines)) | Official |
| Uploading to YouTube by API | Since November 2, 2026, uploads from unverified projects are no longer forced to private ([revision history](https://developers.google.com/youtube/data/revision_history)). [Another Google page](https://developers.google.com/youtube/data/guides/quota_and_compliance_audits) still describes the audit | Official, older pages conflict |
| Publishing to Instagram by API | Professional accounts only. The video must sit at a public web address, which a local editor does not have. Serving other people's accounts needs App Review and business verification ([Meta](https://developers.facebook.com/documentation/instagram-platform/content-publishing)) | Official |
| Clips of other people's video | Facebook ranks reposts lower and can stop them earning. Adding borders, captions or speed changes does not make a clip original ([Meta, March 2026](https://creators.facebook.com/blog/supporting-original-content-on-facebook)) | Official |
| Template-based video on YouTube | Since July 16, 2026, channels with too much repetitive or template-based video can't monetize ([TechCrunch](https://techcrunch.com/2026/07/20/youtube-clarifies-policies-around-ai-slop-and-upsetting-videos/)) | News report |
| Meta's AI ad terms | The May 2024 terms bar using the output outside Meta. A rewrite that drops this was paused in November 2026 ([guide](https://adtestbench.com/guides/meta-generative-ai-ad-terms/)) | Third party |
| AI ads against human ads | In a large Taboola study with university researchers, AI ads had slightly higher click-through (0.76% against 0.65%). The gap closed under tight controls, and ads that did not look like AI did best ([release](https://finviz.com/news/289935/new-study-ai-ads-match-human-creative-in-major-report-from-columbia-university-harvard-university-technical-university-of-munich-and-carnegie-mellon-university-taboola-data-shows-ai-wins-by-appearing-authentically-human-and-prioritizing-visual-trust-signals)) | Press release |

## Appendix B. Gaps I noticed in the current code

This was not part of the request. It came up while matching the agent column to real commands in `packages/core/src` (16:06 UTC on December 22, 2026). The code was still being written, so some of these may already be planned.

The plan already answers the two money complaints a build can fix: `api.ts` describes price estimates, an approval limit, a monthly budget, a spend log, and never resending a request that may have been charged.

| Gap | Where | Related to |
|---|---|---|
| Clip ends are not snapped to sentences. `add_candidates` keeps the times it is given, and `build_clips` only adds 0.06 s before and 0.18 s after. The `sentences()` helper already finds the edges | `commands/studio.ts`, `commands/build.ts`, `transcripts.ts` | Complaint 5 |
| Reframing follows the largest face, not the person speaking. It chooses by size at the start and after each cut. Transcript words already carry a speaker label | `reframe.ts` | Complaint 7 |
| Caption corrections are lost when captions are made again. `edit_caption` and `replace_words` change only the caption clips, while `add_captions` rebuilds them from the uncorrected transcript, and changing the words per caption requires running it | `commands/graphics.ts` | Complaint 18 |
| Caption words do not keep the transcript's confidence value, so doubtful words cannot be underlined | `types.ts` | Complaint 18 |
| The brand kit has words to avoid, but no list of correct spellings for names | `types.ts` | Complaint 18 |
| Assets have no license or allowed-destination field. Stock results arrive with an author and page link, but the asset has nowhere to keep them. This is much harder to add once people have imported media | `types.ts`, `api.ts` | Complaint 15 |
| Nothing marks an asset or ad as containing a synthetic person. The stored `capability` could set it for avatars and lip sync; other generated video needs a question. The ad copy checker reads words only, so it cannot tell that a shot was generated | `types.ts`, `marketing/helpers.ts` | Complaint 20 |
| The chosen placement is saved on the sequence, and `marketing/platforms.ts` lists each placement's margins. `getPlacement` can look them up, but nothing calls it yet, so captions and headlines are placed without them | `commands/structure.ts`, `marketing/helpers.ts` | Ads rank 14, clips rank 16 |
| Nothing plays one side of a stereo recording in both ears. `set_audio` has pan, which only shifts the balance, so a one-sided voice or a two-mic recording stays lopsided | `commands/look.ts` | "Fix sound in one ear" row |
| Ad variants cross hooks with shapes only. There is no option for several bodies or calls to action | `commands/build.ts` | Ads rank 4 |
| Editing a script does not update ads already built from it; each is a separate copy | `commands/build.ts` | "Linked variants" row |
| Fonts can be stored as media, but text styles and the brand kit accept only the built-in list | `commands/schemas.ts`, `commands/library.ts` | "Own fonts" row |

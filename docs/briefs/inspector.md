# Your part: the Inspector (apps/web/src/editor/inspector/**)
Read common.md and ui.md in this folder first. You own everything under `apps/web/src/editor/inspector/`; `Inspector.tsx` there is a stub that must
keep exporting `Inspector`. Ports 4401 (server) and 5201 (web).

The Inspector is the right-hand panel of the editor (280 to 700px wide, usually 330). It is where a professional judges whether this is a real editor:
it must reach the depth of Premiere's Effect Controls plus Lumetri plus Essential Graphics plus Audio, and still be calm. Research to draw on:
`docs/research/editing-software-features.md` (skim the sections on transform, keyframes, colour, audio, text, effects).

What it shows
1. Nothing selected: the open sequence. Name, frame size with aspect presets (9:16, 4:5, 1:1, 16:9 and custom; `set_sequence` explains what happens to clips),
   frame rate, background, target loudness, master volume, the placement whose safe zone is checked (marketing PLATFORMS), length, in/out range, markers
   (name, kind, colour, jump, delete), and versions of this sequence (variant info, parent). Plus a few quick jobs for the whole sequence: cut out pauses and
   filler words, add captions, follow people, punch-ins, snap cuts to the beat, cut-down to a length ("Ask the AI" with askCopilot).
2. Clips selected: sections by what the clip is. With several selected, show the shared values, "mixed" where they differ, and change all of them.
   - Head: name (editable), kind, on/off, story beat, who made it. For AI media: prompt, model, price if known, "Make another like this" and "Change the prompt" (a small
     dialog that calls remakeClip or make with the stored request), rights and limits, synthetic person flag. Pending placeholder: progress, cancel, fill it with own media.
   - Position and size: x, y, scale (linked or separate axes), rotation, anchor, opacity, blend mode, fit, corner radius, border, shadow, flip, reset per section, quick
     place buttons (3x3 grid that respects safe zones, fill, fit). Crop with the on-canvas crop mode (`setView({overlay:'crop'})`).
   - Backdrop, mask (shape, feather, invert, on-canvas mode), green screen key with the eyedropper (`pickColor`).
   - Motion in, out, loop and camera moves (`set_motion`, MOTIONS), each with length and strength.
   - Speed: percent, presets, ramps with a small draggable curve, reverse, keep pitch, freeze, "fill this length".
   - Colour: exposure to saturation sliders, three wheels (lift, gamma, gain) as real colour wheels with luma, curves editor (luma and r/g/b, points can be added,
     dragged, deleted), hue bands, looks with strength (thumbnails can come later), LUT file, before/after hold button, copy grade to other clips.
   - Sound: volume in dB, pan, fades, mute, channels, three-band EQ with a small response curve, high-pass, voice compressor, "Clean up this voice" (remakeClip with
     clean-voice; for the sound of a video clip use detach_audio first), track volume, pan and ducking for the clip's track.
   - Text: content (accent words with *asterisks*, a button for it), font with preview, weight, size, line height, tracking, align, case, fill or gradient, outline, shadow, box, accent, presets.
     Shapes, solids, captions (words with times, emphasis per word, style overrides for this caption against the style of the whole track; `edit_caption`, `set_caption_style`).
   - Effects: list with on/off, reorder by dragging, remove, reset, all parameters from EFFECTS (`ParamDef`), add effect menu with search.
   - Keyframes: every animatable property gets the diamond and previous/next buttons (`useProperty`: canAnimate, animated, keyHere, toggleKey…), plus one "Animation" section
     that lists the animated properties with a small graph per property where keys can be dragged in time and value, and their easing chosen (hold, linear, ease in/out, back, custom
     bezier if core supports it).
   - "Do it with AI" (violet): the changes that fit the clip: cut out the background, restyle with a prompt, sharpen, animate a still, new words for this mouth (lip sync), clean the voice,
     follow people, relight or extend if a model for it exists; each with model choice, settings and price (kit: ModelSelect, ModelSettings, useEstimate; actions: remakeClip,
     removeBackground, followPeople). Hide what cannot apply; for what needs a key show NeedsKey once, not five times.
3. A transition selected (`focus` in useProjectStore): type, length, where it sits on the cut, easing, its parameters, "use on every cut", remove. A marker selected: name, colour, kind, length.

Sections fold (remembered in localStorage), show a dot when something in them differs from the default, and have a reset. Numbers use the units editors expect (%, °, dB, px).
Search field at the top that filters properties by name ("sat", "blur") is welcome if it stays simple. Put new shared bits you need inside your folder.
Everything must go through commands and be undoable as one step per gesture. Check in the page that dragging a slider produces exactly one history entry, that keyframes are
written when a property is animated, and that mixed values work. Test the wheels and curves with real pointer drags.

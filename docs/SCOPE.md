# The full scope

What gets built, how it fits together, in which phases, and when a phase counts as done. Written 22 December 2026, with the numbers of 24 December.

- Where every part stands today: [`STATUS.md`](STATUS.md)
- All 360 features one by one, by hand and with AI: [`FEATURES.md`](FEATURES.md)
- Facts with sources: [`research/`](research)

## 1. What it is

A video editor that runs on your own computer, built for two jobs:

- **Clips.** One long recording becomes many short videos.
- **Ads.** One product becomes many ads to test against each other.

They are two separate studios with their own steps. Both end in the same full timeline, so a person can take over any clip, any word and any frame. The AI
works on that same timeline with the same edits. It never hands over a finished video that cannot be changed.

Five rules decide every question of design:

1. **Whatever a person can do, the AI can do**, with the same edit and the same undo. There is one list of about 220 edits; buttons and AI both use it.
2. **A person can take over at any moment.** What the AI makes is ordinary clips, texts and sounds.
3. **No surprise costs.** You bring your own keys. The price is shown before anything paid starts, and a monthly limit holds.
4. **It works without keys.** Cutting, captions, templates, a rough voice, simple music and free models in the browser. Keys make it better.
5. **Marketing craft is part of the tool**, not a prompt box: hooks, angles, structures, offers, platform rules and claims that get ads rejected.

## 2. The Clips studio

| Step | What a person does | What the AI does |
| - | - | - |
| Source | Drops in a recording, or picks one | Writes down what is said, finds who is speaking |
| Moments | Reads the suggestions, changes start and end by clicking words, adds own moments | Finds the strongest moments, scores each on nine points, says why and what is weak |
| Style | Chooses shape, captions, pace, titles, layout, music | Suggests a style for the kind of recording |
| Clips | Watches the clips side by side, fixes, throws out | Writes titles and post texts, cuts pauses, follows whoever speaks, zooms in between sentences, puts the best line first |
| Export | All at once, or opens one in the timeline | Checks length, captions, loudness and safe areas for each platform |

Done when a one-hour recording gives ten clips that need no more than small corrections, without touching the timeline.

## 3. The Ads studio

| Step | What a person does | What the AI does |
| - | - | - |
| Product | Fills in the product, drops pictures, gives an address | Reads the page: name, price, claims, reviews, pictures. A person says yes to each |
| Pictures | Picks and orders them | Removes the background, puts the product in a new scene |
| Angles | Chooses who the ad speaks to and why they would care | Suggests angles from a library of 25, filled in for this product |
| Hooks | Picks, writes, scores | Writes variations on 79 proven patterns: what is said, shown and written in the first three seconds |
| Script | Edits line by line, sees the length in seconds | Writes in one of 20 structures, keeps to claims that were confirmed |
| Storyboard | Puts real footage, stock or AI shots on each line | Suggests footage for each line, makes the missing shots |
| Voice | Records, or picks a voice | Speaks every hook and script; an AI presenter if wanted |
| Variations | Chooses hooks × scripts × voices × shapes | Builds every combination as its own editable timeline |
| Export | All at once, with file names that say what is in them | Checks claims, rights, notices, small print, platform rules |
| Results | Drops in the table from the ad account | Says which hook or angle won and what to test next |

Done when a product address and a folder of footage give twelve different ads that a person would run.

## 4. The editor

Seventeen groups of features, measured against Premiere Pro, DaVinci Resolve and CapCut. Today: **329 built, 10 partly built, 8 not yet, 13 left out on
purpose.** All 132 features that clips and ads cannot do without are built.

| Group | What it has to do |
| - | - |
| Media | Files, whole folders, links, stock. Folders, tags, search in what is said. Smooth copies for heavy files. Missing files found again |
| Timeline | Any number of tracks; insert, overwrite, append, replace; ripple, roll, slip, slide; linked sound; nested clips; several timelines per project |
| Trimming | By edge, by key, by word: delete a word in the script and the video is cut there. Pauses and filler words in one go |
| Speed | Constant, backwards, freeze, ramps drawn as a line |
| Layout | Shapes 9:16, 4:5, 1:1, 16:9, 2:3; follow people; blurred background; safe areas of every platform |
| Layers | 18 ways of blending, masks, green screen, cut-outs of people and products |
| Colour | Correction, wheels, curves, eight colour ranges, looks, `.cube` files |
| Effects and motion | 41 effects, 28 motions, points in time with a curve editor |
| Cuts | 18 transitions, on one cut or on all |
| Text | 15 styles, shapes, badges, buttons, name labels, your own fonts, brand kit |
| Captions | Word by word, 13 styles, picked-out words, spellings, translation, files in and out |
| Sound | Levels drawn on the clip, equaliser, evening out, cleaning, music that ducks under speech, −14 LUFS |
| Export | Ten platforms, a podcast episode, H.264, HEVC, ProRes, WebM, GIF, stills, sound, caption files, XML for Premiere and Resolve |

## 5. The AI

### It works in four places

- **The copilot** sits beside the timeline on every page. It reads the project, looks at frames, makes edits, starts generations and checks the result. A
  whole reply is one undo. "Plan first" shows the steps and waits. It stops and asks before anything that costs more than the limit you set.
- **Do it with AI** on the thing that is selected: make this shorter, follow the person, clean the voice, write it differently, make a new version.
- **Generate** makes something new: video, picture, voice, presenter, sound, music.
- **The studios** use it for their steps.

### What makes what

| Job | Who can do it | Without a key |
| - | - | - |
| Thinking, writing, looking, editing | Claude | Templates and rules |
| Video from text or a picture, restyling, sharpening | fal.ai (many models), Google | Moves on still pictures |
| Pictures and changes to them | fal.ai, OpenAI, Google | |
| Voices, copying a voice with consent | ElevenLabs, OpenAI, Google, fal.ai | The voice of the computer, for timing |
| Presenters and lip sync | HeyGen, Hedra, fal.ai, ElevenLabs | |
| Music and sounds | ElevenLabs, fal.ai, Google | Built-in beds and effects |
| What is said, word by word | ElevenLabs, OpenAI, Google, fal.ai | A model in the browser |
| Cutting out people, following faces | fal.ai | A model in the browser |
| Stock video and pictures | Pexels, Pixabay (free keys) | |
| Free music and sounds of other people | Openverse | The same, it needs no key |

### Money

Every paid step goes through one gate: find the model, work out the price, compare with the limits, ask, start, write down what it cost. The AI cannot go
around it. Failures that the vendor does not charge are not counted.

### Trust

- Keys are kept by the local server and never reach the page.
- Text from web pages, transcripts and file names is material to work with. It never counts as an instruction.
- Every AI-made file keeps its model, prompt and date. Synthetic people are marked, and the notice that New York and the EU ask for is checked
  before export.
- A generated person is not allowed to claim they used the product; the check says so.

## 6. Marketing craft

- **Hooks:** 79 patterns in groups, each with what is said, what is seen, what is written, when it works and when it is worn out.
- **Angles:** 24, sorted by how much the viewer already knows.
- **Structures:** 18, as beats with times. **Shots:** 49 to choose from. **Calls to action:** 25.
- **Rules:** 65 on claims, health, money, personal attributes, before and after, testimonials, notices and brands, per platform.
- **Placements:** 17 sizes, lengths and safe areas on seven platforms, with the date they were read.
- **Scores with reasons**, never a number alone. A hook is measured on the first words, how concrete it is, whether it raises a question, and length.

## 7. How it is built

```
Browser (React)                                Local server (Node, 127.0.0.1)              Outside
  Studios, timeline, copilot                     Files, folders, smooth copies                Claude
  Project document + 220 edits + undo  <----->   Projects, earlier versions          <---->   fal.ai, ElevenLabs, OpenAI,
  Picture and sound engine (WebGL2)              ffmpeg: read, convert, export                Google, HeyGen, Hedra
  Free AI models                                 Keys, prices, limits, AI requests            Pexels, Pixabay
```

- **One project document**, a plain JSON file: media, timelines, tracks, clips, studio data. Every change is an edit with a checked input.
- **One picture engine** draws the preview, the export, stills and what the AI looks at. What you see is what you get.
- **Everything local.** Media never leaves the computer unless you start a paid step that needs it.

Details for whoever builds on it: [`CLAUDE.md`](../CLAUDE.md).

## 8. Phases

| Phase | What | Done when | State |
| - | - | - | - |
| 0. Foundations | Project document, edits, undo, marketing library | Every edit has a test; random series of edits never break a project | Done |
| 1. Media server | Files and folders in, smooth copies, projects, tasks | A mixed folder arrives with its folders, playable, and survives a restart | Done |
| 2. Picture and sound | Preview, playback, export | The exported file matches the preview, at −14 LUFS | Done, on Linux |
| 3. Editing by hand | Timeline, Inspector, panels, shortcuts | A video can be cut, titled, coloured, mixed and exported without AI | Done, see STATUS |
| 4. AI | Keys, prices, limits, generating, free models, copilot | The copilot edits a real project, asks before spending, and one undo takes it back | Done against stand-ins |
| 5. Ads studio | Section 3 | A product becomes a set of exported ads | Done with made-up products |
| 6. Clips studio | Section 2 | A recording becomes a set of exported clips | Done with made-up recordings |
| 7. The whole way | Real files through every step, handover | Both studios from start to exported file on a fresh copy | Done, on Linux |
| 8. Your Mac, your keys | First run on the MacBook; each vendor once with its cheapest model | Every row of "What makes what" has worked once with a real key; speed measured | Needs you |
| 9. The gaps that matter | The "must" features that were only partly there, then the "should" ones: linked variations, saved styles and templates, camera and screen recording, stickers and scenes, changeable shortcuts and a command search, bleep, speaker colours, spreadsheets, fixing a spoken word by typing, tracking for masks, and what people found who used it | Every "must" feature is built, and a stranger gets from their files to a finished video | Done, but for five "should" features that need accounts or files from other programs |
| 10. Outside connections | Posting to platforms, sending to ad accounts, results back by themselves, review links, control from other agents | An ad goes from script to ad account and its results come back | Needs accounts and approvals from the platforms |
| 11. Working together | A hosted version, sign-in, teams, comments, sharing | Two people work on one brand | A separate decision: it changes cost, storage and privacy |

## 9. Left out on purpose

Editing several cameras at once by hand, 3D, broadcast and cinema formats, surround sound, plug-ins of other companies, film sound work, drawing effects node
by node. Clips and ads do not need them, and each would cost weeks. The XML export opens a project in Premiere or Resolve for the rare case.

## 10. Risks

| Risk | What is done about it |
| - | - |
| Vendors change models, prices and rules often | Models and prices sit in one table per vendor, each with the date it was read; a model can be changed in Settings |
| Nothing was tried with real keys yet | Requests follow the documentation and pass against stand-ins; phase 8 starts with the cheapest model of each vendor |
| Speed on a real computer is unknown | Smooth copies, lower preview quality on demand; to be measured in phase 8 |
| Platform rules differ by country and change | The check explains and links to the reason; it is help, not legal advice |
| Long recordings need a lot of memory at export | About 1.4 GB per hour of sound; fine for clips and ads, a limit for full-length films |
| Finding clips is now free elsewhere | The strength is what comes after: editing, hooks, variations, checks |

## 11. What only you can do

1. Enter keys: Claude and fal.ai first, then ElevenLabs, then free ones for Pexels and Pixabay.
2. Set a monthly limit in Settings before the first paid step.
3. Bring real material: one long recording and one product with footage. That shows more than any test.
4. Decide on a name. "Cutroom" is a working title.
5. Decide whether the repository stays public. It is public now.

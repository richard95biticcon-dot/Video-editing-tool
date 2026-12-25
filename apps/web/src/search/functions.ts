/** What the app can do: keys, tools, menus, the AI, settings and the pages of the studios. What lies in the panels is in panels.ts. */
import { online } from '../lib/place';
import { audibleClips, chaptersOf, clipEnd, clipsThatDiffer, cutOffShots, entrances, findClip, finishedClips, FOLLOWS, mainTrack, momentOf, openRemarks, sequenceDuration, tempoOf, wasHeard } from '@cutroom/core';
import { AppWindow, ArrowRight, AudioLines, BadgeDollarSign, BookmarkPlus, Bot, CalendarClock, Captions, ChartColumn, CircleHelp, Clapperboard, Columns2, Command, Copy, FileInput, FileOutput, FileSearch, FileText, Flag, FolderInput, Gauge, GraduationCap, History, Home, ImageUp, Import, Inbox, KeyRound, Keyboard, Layers, LayoutTemplate, Link, ListChecks, ListRestart, ListVideo, Maximize, Megaphone, MessageSquareShare, MessageSquareText, MousePointerClick, Music, Paintbrush, Palette, PanelLeft, PanelsTopLeft, PenLine, Podcast, RefreshCw, Scissors, Settings2, Sparkles, Tags, Type, Users, Video, type LucideIcon } from 'lucide-react';
import { speakToCopilot } from '../ai/chat/voice';
import { severalSpeak } from '../ai/who';
import { openBrandKit } from '../brandkit';
import { openCasting } from '../casting/open';
import { belongsEntry, openClientWindow } from '../clients';
import { addChapter, selectedIds, targets } from '../editor/actions';
import { voicesFirst } from '../editor/cameras/actions';
import { openCameras } from '../editor/cameras/CamerasDialog';
import { openCover } from '../editor/cover/CoverDialog';
import { nameLayout } from '../editor/layouts/LayoutMenu';
import { chooseLayout, goBack, OWN_KEYS, useLayouts } from '../editor/layouts/store';
import { openDub } from '../editor/dub/work';
import { openMontage } from '../editor/montage/open';
import { allShots } from '../editor/montage/plan';
import { cutToFit, lastMusic } from '../editor/musicFit';
import { balanceNow } from '../editor/panels/audio/Mixer';
import { showSaid } from '../editor/panels/elements/said';
import { GROUPS } from '../editor/panels/generate/jobs';
import { controls } from '../editor/panels/media/SourceViewer';
import { tidyUp } from '../editor/panels/media/actions';
import { hasLayers } from '../editor/panels/media/layers/work';
import { setMedia, useMedia } from '../editor/panels/media/store';
import { openPaper } from '../editor/paper/PaperDialog';
import { markedPart } from '../editor/passage';
import { EDITOR_SHORTCUTS, APP_SHORTCUTS } from '../editor/shortcuts';
import { showWhole } from '../editor/shape';
import { openShorter } from '../editor/shorter/ShorterDialog';
import { useStills } from '../editor/stills/store';
import { arrangeCards, captionsHere, cardsHere, clearCaptions, makeReadable, wordsHere } from '../editor/tidy';
import { clipEntries } from '../editor/timeline/menus';
import { sequenceEntries } from '../editor/timeline/Toolbar';
import { trackMenu } from '../editor/timeline/TrackHeader';
import { openWho } from '../editor/who/WhoDialog';
import { pickPreset } from '../export/form';
import { copyChaptersOf } from '../export/posts';
import { openAccountSheet } from '../export/filling';
import { openPage } from '../export/showing';
import { findMissing, missingFiles } from '../foreign/store';
import { GUIDE } from '../help/guide';
import { openHelp } from '../help/store';
import { show } from '../home/shown';
import { ACTIONS } from '../keys/catalog';
import { go, type Mode } from '../lib/router';
import { openMacroWindow } from '../macros';
import { askAboutNotes, openArrivals, showNotes } from '../notes/store';
import { record } from '../record';
import { showSteps, stepsSoFar } from '../shell/who';
import { versionEntries } from '../shelf';
import { lacks } from '../shelf/take';
import { openWindow, saveThis } from '../shelf/windows';
import { openSettings, type SettingsPage } from '../state/app';
import { getProject, getSequence, run, select, useProjectStore } from '../state/project';
import { useTransport } from '../state/transport';
import { pickAndImport, reportImport, TIMELINE_TYPES, TRANSCRIPT_TYPES } from '../state/uploads';
import { askCopilot, openExport, openGenerate, openLeft, setView, useView } from '../state/view';
import { outOfDate } from '../studios/ads/craft/due';
import { buildAds, framesNow, openWithFiles } from '../studios/ads/flow';
import { lacksTakes, putTakes } from '../studios/ads/media/recorded';
import { bringScript, goTo, useOpen, writeLike } from '../studios/ads/state';
import { askAgain } from '../studios/clips/Again';
import { handOn } from '../studios/clips/looks';
import { showStyle, showTab, sourceOf } from '../studios/clips/state';
import { openTakesOfSelection } from '../takes/store';
import type { MenuEntry } from '../ui';
import { CLIP_MENU, TRACK_MENU, type Known } from './clipMenu';
import { inEditor, on, under, type Entry, type Row } from './entries';
import { exportRows } from './exports';
import { captions, inspector, panels, picture, showSetting } from './panels';
import { whyNot } from './why';

const DOES = new Map([...EDITOR_SHORTCUTS, ...APP_SHORTCUTS].map((s) => [s.id, s.run]));
const ICONS: Partial<Record<string, LucideIcon>> = { Play: Video, Cut: Scissors, Clips: MousePointerClick, Tools: MousePointerClick, Again: ListRestart, Marks: ArrowRight, View: PanelLeft, Layouts: PanelsTopLeft, 'Source viewer': Import };

/** How a switch stands, so that nobody turns off what they wanted on. */
function stateOf(id: string): string | undefined {
  const { snapping, rippleTrim, safeZones, guides, clipList, tool } = useView.getState();
  if (id.startsWith('edit.tool-')) return id === `edit.tool-${tool}` ? 'In use' : undefined;
  const on = ({ 'edit.snapping': snapping, 'edit.ripple': rippleTrim, 'edit.closed-up': Boolean(getSequence().closedUp), 'edit.safe-zones': safeZones, 'edit.guides': guides, 'edit.compare': useStills.getState().open && useStills.getState().on, 'edit.clips': clipList, 'edit.loop': useTransport.getState().loop } as Partial<Record<string, boolean>>)[id];
  return on === undefined ? undefined : on ? 'On now' : 'Off now';
}

function actions(mode: Mode): Entry[] {
  // Own layouts and macros are found by their names, see layouts() and yours(). What works on an open cut has its buttons beside it.
  const rows = ACTIONS.filter((a) => a.id !== 'app.search' && !/^edit\.(layout-own|macro)-|^trim\./.test(a.id) && (DOES.has(a.id) || a.id.startsWith('viewer.'))).flatMap(({ id, group, label, words, alias }) =>
    under(group, ICONS[group] ?? Command, [{ id, label, words, alias, detail: stateOf(id), shortcut: id, blocked: whyNot(id), run: DOES.get(id) ?? (() => controls.act(id)) }]));
  const app = rows.filter((e) => e.id.startsWith('app.'));
  return [...inEditor(mode, rows.filter((e) => !app.includes(e))), ...app];
}

function layouts(): Entry[] {
  const { own, before } = useLayouts.getState();
  const { rightOpen } = useView.getState();
  return under('Layouts', PanelsTopLeft, [
    ...own.map(({ id, name, slot }): Row => ({ id: `layout.${id}`, label: `Layout: ${name}`, words: 'workspace arrange panels own custom', ...(slot > OWN_KEYS ? {} : { shortcut: `edit.layout-own-${slot}` }), run: () => on('edit', () => chooseLayout(id)) })),
    { id: 'layout.save', label: 'Save this layout', detail: 'Which panels are open and how wide they are, under a name.', words: 'workspace arrange panels own custom keep new', run: () => on('edit', () => nameLayout()) },
    { id: 'layout.back', label: 'Panels back to how you had them', words: 'workspace layout reset undo arrange before', blocked: !before && 'You have not changed to another layout yet.', run: () => on('edit', goBack) },
    { id: 'layout.right', label: rightOpen ? 'Close the right panel' : 'Open the right panel', words: 'inspector copilot hide show larger picture sidebar', run: () => on('edit', () => setView({ rightOpen: !rightOpen })) },
  ]);
}

const macros = (): Entry[] => under('Again', ListRestart, [
  { id: 'macro.make', label: 'Make a macro from your last steps', detail: 'Several edits under one name, to do them again on any clip.', words: 'automate batch action record repeat new', run: () => openMacroWindow({ type: 'make' }) },
  { id: 'macro.all', label: 'Macros and their keys', words: 'automate batch actions list manage rename delete shortcut', run: () => openMacroWindow({ type: 'all' }) },
]);

// ---------------------------------------------------------------------------------------------------------------------
// Menus

/** The entries of a menu as one list. What lies in a menu inside of it is named after both, unless its own name is enough. */
const flat = (entries: MenuEntry[], path = ''): Choice[] => entries.flatMap((entry) => {
  if (!entry || entry === 'line' || 'heading' in entry) return [];
  if ('items' in entry) return flat(entry.items, entry.clear ? path : `${path}${entry.label}: `);
  return [{ ...entry, label: `${path}${entry.label}`.replace(/…$/, '') }];
});
type Choice = Extract<MenuEntry, { run: () => void }>;

/** What a menu offers now, and then what it leaves out here, with the reason. */
function rowsOf(kind: 'clip' | 'track', offered: Choice[], known: Known, more: (entry: Choice) => Partial<Row>): Row[] {
  const names = new Set(offered.map((e) => e.label));
  return [
    ...offered.map((e): Row => ({
      id: `${kind}.${e.label}`, label: e.label, words: `${kind} ${known[e.label]?.[0] ?? ''}`, blocked: e.disabled && (e.why ?? `Not for this ${kind}.`), ...(e.tone === 'ai' ? { ai: true } : {}), run: e.run, ...more(e),
    })),
    ...Object.entries(known).filter(([label]) => !names.has(label)).map(([label, [words, needs]]): Row => ({ id: `${kind}.${label}`, label, words: `${kind} ${words}`, blocked: needs, run: () => {} })),
  ];
}

/** For the selected clips, or for the one under the playhead, which is selected first then. */
function clipMenu(): Entry[] {
  const ids = targets();
  const found = ids[0] ? findClip(getSequence(), ids[0]) : null;
  const offered = found ? flat(clipEntries(found.clip, found.track, ids)).filter((e) => !e.shortcut && !/^(Transition from|Fade or wipe|Macros: |Compare |Same end card)/.test(e.label)) : [];
  const detail = found && !selectedIds().length ? `On "${found.clip.name}"` : undefined;
  return under('Clip', MousePointerClick, rowsOf('clip', offered, CLIP_MENU, ({ run, checked }) => ({ detail: checked ? (detail ? `${detail}, on now` : 'On now') : detail, run: () => {
    if (!selectedIds().length) select(ids);
    run();
  } })));
}

const small = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

/** For the track of the selected clip, or of the one under the playhead, or else for the main one. */
function trackEntries(): Entry[] {
  const seq = getSequence();
  const [id] = targets();
  const track = (id && findClip(seq, id)?.track) || mainTrack(seq);
  const set = (key: 'muted' | 'hidden'): void => void (track && run('set_track', { trackId: track.id, [key]: !track[key] }));
  const offered = track ? flat([
    ...trackMenu(track), { label: 'Mute', checked: track.muted, run: () => set('muted') }, track.kind === 'video' && { label: 'Hide', checked: track.hidden, run: () => set('hidden') },
  // The main track has an entry of its own for its gaps.
  ]).filter((e) => !e.shortcut && !(e.label === 'Close gaps' && track.role === 'main')) : [];
  const rows = rowsOf('track', offered, TRACK_MENU, ({ checked }) => ({ detail: `On "${track!.name}"${checked === undefined ? '' : checked ? ', on now' : ', off now'}` }));
  return under('Track', Layers, rows.map((row) => ({ ...row, label: `Track: ${row.label.split(': ').map(small).join(' ')}` })));
}

const OWN_VIDEO = 'passage section part extract excerpt subclip range between in and out points separate own video new sequence teaser';
const TIMELINE_WORDS: [RegExp, string][] = [
  [/^New sequence/, 'create timeline vertical square wide landscape portrait'], [/^Copy into another shape: 16/, 'duplicate resize aspect ratio reformat version youtube landscape tv wide horizontal'], [/^Copy into another shape: 9/, 'duplicate resize aspect ratio reformat version tiktok reels shorts stories vertical upright portrait'], [/^Copy into another shape: 1:/, 'duplicate resize aspect ratio reformat version instagram linkedin feed square'], [/^Copy into another shape/, 'duplicate resize aspect ratio reformat version instagram feed tall'], [/^Duplicate/, 'copy sequence version'], [/^Rename/, 'name title call video clip episode'],
  [/^Same end card/, 'closing card outro logo button cta offer address share copy put into every ad all versions videos everywhere at once sign-off larger longer'],
  [/^Shorter/, 'cutdown cut down 30 15 6 second seconds make it shorter shorten trim length'], [/^Put another/, 'nest nested compound combine join merge timelines intro outro end card insert sequence'], [/^(Another language|Lines in)/, 'translate dub dubbing localise localize foreign say again correct'], [/^Fill from a table/, 'excel csv spreadsheet price list catalogue products batch data template variables fields'], [/^Texts for the post/, 'post text caption description title hashtags primary text headline ad copy copywriting write social tiktok instagram youtube facebook meta linkedin what to write beside the video show notes shownotes episode podcast'], [/^Update/, 'versions variants bring changes'], [/^Marked part/, OWN_VIDEO], [/^What changed/, 'compare difference diff before after earlier version versions side by side wipe take back revert what did i change'], [/^Delete/, 'remove sequence'],
];

function timelineMenu(): Entry[] {
  const main = mainTrack(getSequence());
  const gaps = main?.clips.some((c, i, all) => c.start > (i ? clipEnd(all[i - 1]!) : 0));
  const own = flat(sequenceEntries()).filter((e) => e.checked === undefined).map((e): Row => ({
    id: `timeline.${e.label.startsWith('Delete') ? 'delete' : e.label}`, label: /^(Duplicate|Rename)$/.test(e.label) ? `${e.label} this timeline` : e.label, words: `sequence ${TIMELINE_WORDS.find(([name]) => name.test(e.label))?.[1] ?? ''}`, blocked: e.disabled && (e.why ?? 'Not for this timeline.'), run: e.run,
  }));
  return under('Timeline', ListVideo, [
    ...own,
    ...(markedPart() ? [] : [{ id: 'timeline.passage', label: 'Marked part as its own video', words: OWN_VIDEO, blocked: 'Mark where it begins and ends on the timeline first, or select its words in the script.', run: () => {} }]),
    { id: 'track.gaps', label: 'Close every gap on the main track', words: 'remove spaces black holes ripple', blocked: !gaps && 'The main track has no gaps.', run: () => void run('close_gaps', { trackId: main!.id }) },
    { id: 'track.video', label: 'Add a video track', words: 'layer new', icon: Layers, run: () => void run('add_track', { kind: 'video' }) },
    { id: 'track.audio', label: 'Add an audio track', words: 'layer new sound', icon: Layers, run: () => void run('add_track', { kind: 'audio' }) },
    { id: 'timeline.cards', label: 'Arrange every card', detail: 'Product, logo, words and button on the colour cards of this timeline, nothing on top of anything else.', words: 'closing end card product shot layout align tidy overlap clean up order', icon: LayoutTemplate, blocked: !cardsHere() && 'There is no colour card with something on it.', run: arrangeCards },
    { id: 'timeline.readable', label: 'Make all words readable', detail: 'Titles and captions get another colour, an outline or a label where nobody could read them.', words: 'contrast legible text titles captions colour color hard to read white on white', icon: Type, blocked: !wordsHere() && 'There are no titles or captions on this timeline.', run: () => makeReadable() },
    { id: 'timeline.captions', label: 'Put all captions in the clear', detail: 'Off faces and the product, and clear of what the apps draw over a video.', words: 'subtitles position place height lower higher cover covered hide hidden mouth safe zone margin', icon: Captions, blocked: !captionsHere() && 'There are no captions on this timeline.', run: clearCaptions },
    { id: 'timeline.balance', label: 'Balance everything', detail: 'Voices equally loud from sentence to sentence, music under speech, effects below the voice.', words: 'sound audio mix mixer loudness volume levels leveler normalise normalize lufs ducking even uneven passages quiet loud', icon: Gauge, run: balanceNow },
    { id: 'timeline.pace', label: 'Pace of the whole video', detail: 'Everything a little faster or slower: shots, voices, titles, captions and cuts.', words: 'speed up slow down faster slower tempo 1.1x 1.2x all clips playback rate', icon: Gauge, blocked: tempoOf(getSequence()) === null && 'Put footage or a voice on the timeline first.', run: () => {
      select([]);
      showSetting('seq.pace');
    } },
    { id: 'timeline.whole', label: 'Show cut-off shots whole, on a blurred copy', detail: 'Upright films in a wide video, wide ones in an upright one. A blurred copy fills the rest of the frame.', words: 'blur blurred background bars sides vertical upright landscape canvas fit fill letterbox pillarbox cropped 16:9 9:16', icon: Maximize, blocked: !cutOffShots(getProject(), getSequence()).length && 'Every shot here shows most of its picture.', run: () => showWhole() },
    { id: 'timeline.montage', label: 'Cut films and photos to music', detail: 'Onto the beat of a song in one go: the marked ones, or all there are.', words: 'beat beats sync synchronise synchronize rhythm montage travel reel highlight highlights slideshow song music video automatic auto cut first rough cut assembly', icon: Music, blocked: !allShots(getProject().assets).length && 'Bring in films or photos first.', run: () => openMontage() },
    { id: 'timeline.voices', label: 'Let new voices come first', detail: 'Whoever begins to speak is heard a moment before they are seen, at every cut of a conversation.', words: 'j cut l cut split edit overlap lead sound audio before video picture later delay conversation interview podcast dialogue multicam cameras', icon: AudioLines, blocked: !entrances(getProject(), getSequence(), useProjectStore.getState().transcripts).length && 'Nobody else begins to speak at a cut here.', run: () => voicesFirst(FOLLOWS) },
    { id: 'timeline.music', label: 'End the music with the video', detail: 'Cuts it where two places sound alike, so that its own ending comes last.', words: 'song length shorter longer fit loop repeat remix ending outro', icon: Music, blocked: !lastMusic(getProject().assets, getSequence()) && 'Put music on the timeline first.', run: () => void cutToFit() },
    { id: 'timeline.numbers', label: 'Numbers somebody says, as graphics', detail: 'Found in what is said here. Each goes to its moment.', words: 'chart graph statistics stats data figures count up percent spoken speech transcript infographic', icon: ChartColumn, blocked: !audibleClips(getProject(), getSequence()).length && 'Nobody speaks on this timeline.', run: showSaid },
    { id: 'timeline.chapter', label: 'Begin a chapter here', detail: 'A marker at the playhead, with a name. Chapters go into the file you export.', words: 'marker youtube timestamps sections podcast table of contents', icon: Flag, blocked: !sequenceDuration(getSequence()) && 'The timeline is still empty.', run: () => addChapter() },
    { id: 'timeline.chapters', label: 'Copy the chapters', detail: 'Their times and names, to paste into the text under the video.', words: 'timestamps youtube description markers list table of contents', icon: Copy, blocked: !chaptersOf(getSequence()).length && 'There are no chapters yet. They are markers of the kind Chapter.', run: () => copyChaptersOf(getSequence()) },
    { id: 'timeline.cover', label: 'Choose a cover', detail: 'Moments that would work, with words on top. The export writes it beside the video.', words: 'thumbnail poster preview picture still title frame youtube reels shorts tiktok profile grid', icon: ImageUp, blocked: !sequenceDuration(getSequence()) && 'The timeline is still empty.', run: openCover },
  ]);
}

// ---------------------------------------------------------------------------------------------------------------------
// The AI

const JOBS: [id: string, label: string, words: string][] = [
  ['jobs.pauses', 'Cut out the pauses', 'silence silences remove delete filler words um ums uh uhs uhm ahs tighten jump cut laughs laughter dead air'], ['jobs.captions', 'Add captions, or write them again', 'subtitles transcribe automatic'], ['jobs.follow', 'Follow people', 'auto reframe track face crop pan'],
  ['jobs.punch', 'Punch in', 'zoom jump cuts talking head'], ['jobs.smooth', 'Smooth the jumps', 'morph cut smooth cut hide jump cuts talking head flow'], ['jobs.beat', 'Cut on the beat', 'music rhythm sync snap'],
];

const making = (group: string, label: string): string => (/^From /.test(label) ? `Make: ${group} ${label.toLowerCase()}` : `Make: ${label.toLowerCase()}`);
/** What the things that can be made are called elsewhere. */
const MADE: Partial<Record<string, string>> = {
  presenter: 'avatar talking head person spokesperson ugc creator', 'image-words': 'picture photo thumbnail', 'image-picture': 'picture product photo change', voiceover: 'text to speech tts narration speaker', 'copy-voice': 'clone', 'other-voice': 'another voice changer speech to speech convert swap speaker disguise anonymous', split: 'separate stems take apart unmix isolate voice music effects vocals instrumental karaoke speakers', music: 'song track',
  'cut-out': 'background removal remove transparent', sharpen: 'upscale enhance resolution 4k', change: 'restyle replace background', erase: 'remove object inpaint person logo clean plate', wider: 'outpaint extend expand uncrop reframe fill frame black bars', lips: 'lip sync lipsync dub translate', clean: 'noise reduction denoise',
};

/** The video with several people that is being worked on: the source in the Clips studio, else what is on the timeline. */
function talkOf(mode: Mode): string | undefined {
  const { assets, clip: { sourceAssetId } } = getProject();
  const seq = getSequence();
  const used = [...targets().map((id) => findClip(seq, id)?.clip.assetId), ...seq.tracks.flatMap((t) => t.clips.map((c) => c.assetId))];
  const order = mode === 'clips' ? [sourceAssetId, ...used] : [...used, sourceAssetId];
  return [...new Set([...order, ...Object.keys(assets)])].find((id): id is string => !!id && assets[id]?.kind === 'video' && severalSpeak(id));
}

/** The recording that a transcript with another name is meant for: the source in the Clips studio, else the only one that is heard here, or that has no words yet. */
function recordingHere(mode: Mode): string | undefined {
  const project = getProject();
  if (mode === 'clips') return sourceOf(project)?.id;
  const heard = [...new Set(audibleClips(project, getSequence()).map((c) => c.asset))];
  const silent = heard.filter((a) => !wasHeard(a));
  const [one, ...more] = silent.length ? silent : heard;
  return more.length ? undefined : one?.id;
}

const ai = (mode: Mode): Entry[] => [
  ...inEditor(mode, under('With AI', Sparkles, JOBS.map(([id, label, words]) => ({ id, label, words: `automatic ${words}`, ai: true, run: () => {
    select([]);
    showSetting('seq.jobs', id);
  } })))),
  ...inEditor(mode, under('With AI', Sparkles, [{ id: 'jobs.shorter', label: 'Make it shorter', words: 'cutdown version length seconds', ai: true, run: openShorter }])),
  ...under('With AI', Sparkles, [{ id: 'jobs.language', label: 'Translate it and have it spoken', detail: 'A copy in another language, with new voices, captions and titles.', words: 'another language dub dubbing translation foreign localise localize spanish german french voice lip sync', ai: true, run: () => openDub() }]),
  ...under('With AI', Sparkles, GROUPS.flatMap((group) => group.jobs.map((job) => ({
    id: `make.${job.id}`, label: making(group.label.toLowerCase(), job.label), words: `generate generator create new ai ${group.label} ${MADE[job.id] ?? ''} ${job.slots?.references ? 'product photo' : ''}`, ai: true, run: () => on('edit', () => openGenerate({ capability: job.does[0]! })),
  })))),
  ...under('Cut', Scissors, [
    { id: 'cut.paper', label: 'Cut on paper', detail: 'Choose what was said, line by line, or have a first cut of a certain length suggested, and get a timeline from it.', words: 'edit rough cut transcript interview takes assembly order suggest summary highlights short version teaser trailer supercut seconds minutes shape landscape vertical', run: () => on('edit', () => openPaper()) },
    { id: 'cut.cameras', label: 'One cut from several cameras', detail: 'Lined up by their sound. The picture goes to whoever speaks.', words: 'multicam multi camera sync angle switch podcast', run: () => on('edit', () => openCameras()) },
    { id: 'cut.who', label: 'Who is who', detail: 'Which face goes with which voice. Following, showing both people and name labels go by it.', words: 'faces people speakers names identify recognise recognize wrong person shown follow both podcast interview guest host', icon: Users, blocked: !talkOf(mode) && 'No video here has words that tell several voices apart.', run: () => openWho(talkOf(mode)!) },
    { id: 'cut.takes', label: 'Find the takes of a script', detail: 'Every line of the ad gets the recording in which it is said best.', words: 'match lines recordings footage filmed best take select selects voice storyboard', icon: ListChecks, blocked: lacksTakes(getProject(), useProjectStore.getState().transcripts, useOpen.getState().scriptId) ?? false, run: () => on('ads', () => { goTo('storyboard'); putTakes(); }) },
    { id: 'cut.like', label: 'Write a script built like another ad', detail: 'Its beats, by its shots and words, to fill in. Nothing that it says or shows.', words: 'structure borrow reference example competitor inspiration swipe file template breakdown teardown analyse analyze copy beats advert', icon: Megaphone, run: () => writeLike() },
    { id: 'cut.ready', label: 'Use a script you have', detail: 'Pasted, or from a Word, PDF or Excel file. It is taken apart into its beats, with the openings to test.', words: 'bring import paste own finished written document docx table columns voiceover vo storyboard text', icon: FileText, run: () => bringScript() },
  ]),
  ...under('With AI', Sparkles, [
    { id: 'ai.ask', label: 'Write to the copilot', words: 'chat assistant claude help question', ai: true, run: () => askCopilot('') },
    { id: 'ai.speak', label: 'Speak to the copilot', detail: 'Written down in this browser. Nothing you say leaves this computer.', words: 'voice command microphone dictate dictation talk say hands free', ai: true, run: speakToCopilot },
    { id: 'ai.person', label: 'Put somebody in front of the camera', detail: 'Made up, or from a photo. They hold, use or wear your product, and can say your lines.', words: 'person model actor creator ugc holds holding hand wears wearing clothes try on fashion presenter avatar product influencer', ai: true, run: () => void openCasting() },
    { id: 'ai.notes', label: 'Let the copilot do the notes', detail: 'One after the other, and it marks what it has done.', words: 'feedback comments client changes revision work through', ai: true, blocked: !openRemarks(getSequence()).length && 'No note on this timeline is open.', run: () => on('edit', () => askAboutNotes()) },
  ]),
];

// ---------------------------------------------------------------------------------------------------------------------
// The rest of the app

const PAGES: [SettingsPage, string, string, LucideIcon][] = [
  ['keys', 'API keys', 'connect vendor openai claude anthropic elevenlabs fal token account', KeyRound], ['models', 'Models', 'default ai model claude quality thinking', Sparkles], ['spend', 'Spending', 'budget limit cost money price month', BadgeDollarSign],
  ['shortcuts', 'Keyboard', 'shortcuts hotkeys premiere resolve final cut capcut change keys', Keyboard], ...(online ? [] : [['assistants', 'Other assistants', 'claude code desktop mcp connect outside', Bot] satisfies [SettingsPage, string, string, LucideIcon]]), ['general', online ? 'Your Cutroom' : 'This computer', 'folder data ffmpeg version layout reset downloads', Settings2],
];

const ADS = [
  ['product', 'Product', 'offer page brief url website shop pdf word document read'], ['angles', 'Angles', 'ideas'], ['hooks', 'Hooks', 'ideas variations openings first seconds'], ['script', 'Script', 'write words'], ['storyboard', 'Storyboard', 'shots plan scenes'], ['variants', 'Ads', 'versions variations test results posts excel csv ad account report numbers'],
] as const;
const CLIPS = [
  ['source', 'Recording', 'words transcribe'], ['moments', 'Moments', 'find best mark by hand yourself in out points'],
  ['style', 'Style', 'captions look shape vertical framing follow speaker both people split screen pauses laughs filler words pace headline progress bar brand colours colors fonts music background song under every clip'],
  ['review', 'Finished clips', 'posts hashtags description publish'],
] as const;

const NO_CLIP = 'Open a finished clip first.';

/** Why the look of the open timeline cannot be handed on to the clips. */
function keepsItsLook(): string | false {
  const [project, seq] = [getProject(), getSequence()];
  const finished = finishedClips(project);
  if (!finished.includes(seq)) return NO_CLIP;
  return !clipsThatDiffer(project, seq).length && (finished.length > 1 ? 'All clips look like this one already.' : 'There is no other finished clip yet.');
}

function places(mode: Mode): Entry[] {
  const { id, name, kind } = getProject();
  const project = { id, name, kind };
  const bring = (folder: boolean) => () => void pickAndImport({ folder }).catch(reportImport);
  const tidy = (what: 'doubles' | 'roles') => () => on('edit', () => {
    openLeft('media');
    tidyUp(what);
  });
  const byLink = () => on('edit', () => {
    openLeft('media');
    setMedia({ dialog: { type: 'link' } });
  });
  const designs = Object.values(getProject().assets).filter(hasLayers);
  const apart = 'photoshop psd layers layered design designer separate split extract product cut out';
  return [
    ...under('Settings', Settings2, PAGES.map(([page, label, words, icon]) => ({ id: `settings.${page}`, label: `Settings: ${label}`, words: `preferences options ${words}`, icon, run: () => openSettings(page) })).concat({
      id: 'settings.compare', label: 'Check the paid models before you pay', words: 'compare models services publish today still work retired deprecated changed price settings schema up to date free test keys', icon: ListChecks, run: () => openSettings('models'),
    })),
    ...under('Guide', CircleHelp, [
      { id: 'help', label: 'How to use it', alias: 'Help', words: 'help guide manual learn explain tutorial beginner instructions', run: () => openHelp() },
      ...GUIDE.map(({ title }) => ({ id: `help.${title}`, label: `Guide: ${title}`, words: 'help manual how', run: () => openHelp(title) })),
    ]),
    ...under('Go to', AppWindow, [
      ...(mode === 'edit' ? [] : [{ id: 'go.edit', label: 'Editor', words: 'timeline full manual edit', run: () => on('edit', () => {}) }]),
      ...ADS.map(([step, label, words]): Row => ({ id: `ads.${step}`, label: `Ads studio: ${label}`, words: `step advert campaign ${words}`, icon: Megaphone, run: () => on('ads', () => void (getProject().ad.step !== step && run('set_ad_settings', { step }))) })),
      ...CLIPS.map(([step, label, words]): Row => ({ id: `clips.${step}`, label: `Clips studio: ${label}`, words: `step shorts podcast long video ${words}`, icon: Scissors, run: () => on('clips', () => void (getProject().clip.step !== step && run('set_clip_settings', { step }))) })),
      { id: 'go.home', label: 'All projects', words: 'home start open another project close create a new project duplicate delete template', icon: Home, run: () => go('/') },
    ]),
    ...under('Project', FolderInput, [
      { id: 'project.import', label: 'Import files', words: 'upload add media footage open gif photo video picture song pdf word document brief script logo font', icon: Import, run: bring(false) },
      { id: 'project.folder', label: 'Import a folder', words: 'upload add media footage directory', icon: FolderInput, run: bring(true) },
      { id: 'project.link', label: 'Import from a link or a path', detail: 'Also a sharing link of Google Drive or Dropbox.', words: 'url web address download add media onedrive cloud shared', icon: Link, run: byLink },
      { id: 'project.transcript', label: 'Use a transcript you have', detail: 'An .srt or .vtt file from Descript, Riverside, Zoom and others. Names in it become the speakers.', words: 'import upload words text subtitles captions transcribe transcription speech teams otter', icon: FileText, blocked: !Object.values(getProject().assets).some((a) => a.hasAudio) && 'Import the recording first.', run: () => void pickAndImport({ accept: TRANSCRIPT_TYPES, wordsFor: recordingHere(mode) }).catch(reportImport) },
      { id: 'project.podcast', label: 'Bring in an episode of a podcast', detail: 'From its web page, its page on Apple Podcasts, or its feed.', words: 'rss feed itunes import link show recording download', icon: Podcast, run: byLink },
      { id: 'project.foreign', label: 'Open a timeline from another program', detail: 'Premiere Pro, DaVinci Resolve, Final Cut Pro and others: XML, FCPXML, OpenTimelineIO or EDL.', words: 'import premiere pro davinci resolve final cut avid fcp otio project sequence conform interchange exchange came back', icon: FileInput, run: () => void pickAndImport({ accept: TIMELINE_TYPES }).catch(reportImport) },
      { id: 'project.missing', label: 'Find missing files', detail: 'Show the folder they are in now. Cuts and effects stay.', words: 'offline lost relink reconnect moved media red disk drive footage', icon: FileSearch, blocked: !missingFiles().length && 'No file is missing.', run: findMissing },
      { id: 'project.doubles', label: 'Find doubles in the library', detail: 'Files that show or play the same.', words: 'duplicate copy twice same similar takes clean tidy up space media', icon: Copy, run: tidy('doubles') },
      { id: 'project.filmed', label: 'Put the library in the order it was filmed', detail: 'By day and time, whichever phone or camera it is from.', words: 'sort order files clips date taken recorded chronological chronology time timestamp trip travel holiday wedding event vlog day arrange media', icon: CalendarClock, run: () => on('edit', () => {
        openLeft('media');
        setMedia({ sort: 'filmed' });
      }) },
      { id: 'project.takes', label: 'Compare takes', detail: 'Two to four pictures or videos side by side, playing together. Keep the best one.', words: 'versions variants alternatives generations next to each other pick choose best better favourite favorite shot which one is ab test split screen', icon: Columns2, run: () => openTakesOfSelection(useMedia.getState().picked) },
      { id: 'project.roles', label: 'Say what each file is', detail: 'B-roll, talking to camera, product and so on.', words: 'sort tag label role describe classify organise organize tidy up media library', icon: Tags, run: tidy('roles') },
      ...designs.slice(0, 8).map((file): Row => ({ id: `project.layers.${file.id}`, label: `Take the layers of "${file.name}" apart`, detail: 'Each layer or group as a picture, and back together on the timeline.', words: apart, icon: Layers, run: () => on('edit', () => {
        openLeft('media');
        setMedia({ dialog: { type: 'layers', id: file.id } });
      }) })),
      ...(designs.length ? [] : [{ id: 'project.layers', label: 'Take the layers of a Photoshop file apart', words: apart, icon: Layers, blocked: 'Import a Photoshop file first.', run: () => {} }]),
      { id: 'project.record', label: 'Record the camera, the screen or a voice', words: 'recording webcam microphone voiceover capture teleprompter', icon: Video, run: record },
      { id: 'project.brand', label: 'Brand kit', detail: 'Logo, colours, fonts and voice, used by titles, captions and the AI.', words: 'branding colors tone spelling words style guide podcast show name cover', icon: Palette, run: () => openBrandKit() },
      { id: 'project.learned', label: 'What the brand has learned', detail: 'Rules from what you corrected, which the AI keeps to.', words: 'memory remember rules house style guide never always preferences teach learn corrections brand kit', icon: GraduationCap, run: () => openBrandKit('learned') },
      { id: 'project.product', label: 'Keep this product for the next project', detail: 'Its facts, offer, proof, people and pictures.', words: 'save product library catalogue catalog reuse again other projects ads shelf yours brief', icon: BookmarkPlus, blocked: lacks('product', getProject(), getSequence(), []) ?? false, run: () => saveThis('product') },
      { id: 'ads.renew', label: 'Build ads again that are out of date', detail: 'With the hooks, lines, voices and pictures as they are now. Those with work of your own stay as they are.', words: 'renew refresh rebuild update outdated old ads new voice versions', icon: RefreshCw, blocked: !outOfDate(getProject()).length && 'Every ad is up to date, or holds work of your own.', run: () => on('ads', () => { goTo('variants'); void buildAds({ renew: outOfDate(getProject()) }); }) },
      { id: 'ads.files', label: 'Open hooks with my films and pictures', detail: 'Those that anybody can say get their first frame from your files.', words: 'first frame opening shot b-roll footage without filming camera', icon: Clapperboard, blocked: !framesNow().length && 'No hook is waiting for a first frame, or there is no film and no picture of the product yet.', run: () => on('ads', () => { goTo('hooks'); openWithFiles(); }) },
      { id: 'clips.captions', label: 'Captions of the clips', detail: 'Style, font, colours, size and height for every new clip.', words: 'subtitles look letters brand kit place position lower higher default studio by speaker people calm phrases karaoke', icon: Captions, run: () => on('clips', () => showStyle('Captions')) },
      { id: 'clips.headline', label: 'Headline of the clips', detail: 'Its look, size and height, and how long it stays.', words: 'hook title label card outline top stay until the end seconds letters brand studio', icon: Type, run: () => on('clips', () => showStyle('Headline')) },
      { id: 'clips.look', label: 'One look for all clips', detail: 'Captions and headline of the open clip, for every finished clip and for new ones.', words: 'same style consistent series hand on copy apply to others captions headline brand', icon: Paintbrush, blocked: keepsItsLook(), run: () => handOn(getSequence()) },
      { id: 'clips.words', label: 'Correct a word in this clip', detail: 'What is said in it, as text. The captions of all clips follow.', words: 'wrong caption typo spelling misheard fix transcript subtitles cut a sentence out', icon: PenLine, blocked: !finishedClips(getProject()).includes(getSequence()) && NO_CLIP, run: () => on('clips', () => showTab('words')) },
      { id: 'clips.again', label: 'Make this clip again', detail: 'From its moment, in the style as it is now. It asks first when there is work of yours on it.', words: 'rebuild redo renew remake refresh update start end opening framing', icon: RefreshCw, blocked: !momentOf(getProject(), getSequence().id) && NO_CLIP, run: () => on('clips', () => askAgain(getSequence().id)) },
      { id: 'project.check', label: 'Check for problems before it goes out', detail: 'The export window lists them.', words: 'review platform rules policy compliance safe zones claims loudness mistakes warnings', icon: ListChecks, run: () => openExport() },
      { id: 'project.onward', label: 'Go on in another editing program', detail: 'The timeline as a file for Premiere Pro, DaVinci Resolve, Final Cut Pro and others: XML, FCPXML, OpenTimelineIO or EDL.', words: 'export premiere pro davinci resolve final cut avid fcp otio sequence interchange exchange hand over handoff round trip conform finish', icon: FileOutput, run: () => { pickPreset('edit'); openExport(); } },
      ...exportRows(),
      { id: 'project.show', label: 'Show it to someone', detail: 'One file with finished videos in it. Notes and approvals come back.', words: 'client customer feedback review link approve approval sign off comments send share page html proof', icon: MessageSquareShare, run: () => openPage() },
      { id: 'project.account', label: 'Put the ads into your ad account', detail: 'Many at once: finished videos with their names and texts go into a sheet that your account takes in.', words: 'bulk import upload launch publish meta facebook instagram tiktok google ads manager sheet csv excel campaign ad set', icon: Megaphone, run: () => openAccountSheet() },
      { id: 'project.notes', label: 'Notes on this timeline', detail: 'What should change, each at its moment, beside the picture.', words: 'feedback comments client review approval annotations remarks list', icon: MessageSquareText, run: () => on('edit', showNotes) },
      { id: 'project.arrivals', label: 'Add notes that came back', detail: 'A file or a text from somebody you sent a page to.', words: 'client customer feedback comments review approval import read answer paste', icon: Inbox, run: () => openArrivals() },
      { id: 'project.name', label: 'Rename this project', words: 'name title', icon: PenLine, run: () => document.querySelector<HTMLElement>('input[aria-label="Project name"]')?.focus() },
      { id: 'project.steps', label: 'Who did what', detail: 'Every step with who did it and when, also from earlier days. It can be saved as a text.', words: 'history log record list steps changes undo person copilot assistant when audit protocol trail', icon: History, blocked: !stepsSoFar().length && 'Nothing was done in this project yet.', run: () => showSteps() },
      { id: 'project.version', label: 'Save a version', words: 'snapshot backup history', icon: Copy, run: () => openWindow({ type: 'version', project }) },
      ...flat(versionEntries(project)).map((e): Row => ({ id: `project.${e.label}`, label: e.label === 'Versions' ? 'Versions of this project' : e.label, words: 'project backup snapshot restore history go back to an old version earlier older previous template package archive', icon: Copy, run: e.run })),
    ]),
  ];
}

function whose(): Entry[] {
  const { id, name, kind, brand } = getProject();
  const { client } = useProjectStore.getState();
  const words = 'client customer company workspace assign move give project for whom';
  return under('Client', Users, [
    ...(client ? [
      { id: 'client.all', label: `Client: everything for ${client.name}`, detail: 'Their projects, and what is kept for them.', words: `${words} other projects switch`, icon: Home, run: () => { show(client.id); go('/'); } },
      { id: 'client.edit', label: `Client: name, colour and note of ${client.name}`, words: `${words} rename color`, icon: PenLine, run: () => openClientWindow({ type: 'client', client }) },
    ] : []),
    ...flat([belongsEntry({ id, name, kind, ...(client ? { clientId: client.id } : {}) }, brand.name)]).map((e): Row => ({ id: `client.${e.label}`, label: e.label.replace('Belongs to:', 'Client:'), words, detail: e.checked ? 'This project is here.' : 'Moves this project there.', run: e.run })),
  ]);
}

/** Everything but what is in the project itself. What people do most comes first, because it wins where two fit equally well. */
export const functions = (mode: Mode): Entry[] => [
  ...actions(mode), ...inEditor(mode, [...clipMenu(), ...timelineMenu(), ...trackEntries()]), ...panels(), ...macros(), ...layouts(), ...ai(mode), ...inEditor(mode, [...inspector(), ...picture(), ...captions()]), ...places(mode), ...whose(),
];

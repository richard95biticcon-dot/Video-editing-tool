/** What the app can do: keys, tools, menus, the AI, settings and the pages of the studios. What lies in the panels is in panels.ts. */
import { clipEnd, findClip, mainTrack, openRemarks } from '@cutroom/core';
import { AppWindow, ArrowRight, BadgeDollarSign, BookmarkPlus, Bot, Command, Copy, FolderInput, Gauge, Home, Import, Inbox, Keyboard, KeyRound, Layers, Link, ListChecks, ListVideo, Megaphone, MessageSquareShare, MessageSquareText, MousePointerClick, Palette, PanelLeft, PenLine, Scissors, Settings2, Sparkles, Tags, Video, type LucideIcon } from 'lucide-react';
import { openBrandKit } from '../brandkit';
import { selectedIds, targets } from '../editor/actions';
import { openCameras } from '../editor/cameras/CamerasDialog';
import { balanceNow } from '../editor/panels/audio/Mixer';
import { GROUPS } from '../editor/panels/generate/jobs';
import { controls } from '../editor/panels/media/SourceViewer';
import { tidyUp } from '../editor/panels/media/actions';
import { hasLayers } from '../editor/panels/media/layers/work';
import { setMedia } from '../editor/panels/media/store';
import { openPaper } from '../editor/paper/PaperDialog';
import { EDITOR_SHORTCUTS, APP_SHORTCUTS } from '../editor/shortcuts';
import { openShorter } from '../editor/shorter/ShorterDialog';
import { clipEntries } from '../editor/timeline/menus';
import { sequenceEntries } from '../editor/timeline/Toolbar';
import { trackMenu } from '../editor/timeline/TrackHeader';
import { openPage } from '../export/showing';
import { ACTIONS } from '../keys/catalog';
import { go, type Mode } from '../lib/router';
import { askAboutNotes, openArrivals, showNotes } from '../notes/store';
import { record } from '../record';
import { versionEntries } from '../shelf';
import { lacks } from '../shelf/take';
import { openWindow, saveThis } from '../shelf/windows';
import { openSettings, type SettingsPage } from '../state/app';
import { getProject, getSequence, run, select } from '../state/project';
import { useTransport } from '../state/transport';
import { pickAndImport, reportImport } from '../state/uploads';
import { askCopilot, openExport, openGenerate, openLeft, useView } from '../state/view';
import type { MenuEntry } from '../ui';
import { CLIP_MENU, TRACK_MENU, type Known } from './clipMenu';
import { inEditor, on, under, type Entry, type Row } from './entries';
import { captions, inspector, panels, picture, showSetting } from './panels';
import { whyNot } from './why';

const DOES = new Map([...EDITOR_SHORTCUTS, ...APP_SHORTCUTS].map((s) => [s.id, s.run]));
const ICONS: Partial<Record<string, LucideIcon>> = { Play: Video, Cut: Scissors, Clips: MousePointerClick, Tools: MousePointerClick, Marks: ArrowRight, View: PanelLeft, 'Source viewer': Import };

/** How a switch stands, so that nobody turns off what they wanted on. */
function stateOf(id: string): string | undefined {
  const { snapping, rippleTrim, safeZones, guides, clipList, tool } = useView.getState();
  if (id.startsWith('edit.tool-')) return id === `edit.tool-${tool}` ? 'In use' : undefined;
  const on = ({ 'edit.snapping': snapping, 'edit.ripple': rippleTrim, 'edit.closed-up': Boolean(getSequence().closedUp), 'edit.safe-zones': safeZones, 'edit.guides': guides, 'edit.clips': clipList, 'edit.loop': useTransport.getState().loop } as Partial<Record<string, boolean>>)[id];
  return on === undefined ? undefined : on ? 'On now' : 'Off now';
}

function actions(mode: Mode): Entry[] {
  const rows = ACTIONS.filter((a) => a.id !== 'app.search' && (DOES.has(a.id) || a.id.startsWith('viewer.'))).flatMap(({ id, group, label, words }) =>
    under(group, ICONS[group] ?? Command, [{ id, label, words, detail: stateOf(id), shortcut: id, blocked: whyNot(id), run: DOES.get(id) ?? (() => controls.act(id)) }]));
  const app = rows.filter((e) => e.id.startsWith('app.'));
  return [...inEditor(mode, rows.filter((e) => !app.includes(e))), ...app];
}

// ---------------------------------------------------------------------------------------------------------------------
// Menus

/** The entries of a menu as one list. What lies in a menu inside of it is named after both. */
const flat = (entries: MenuEntry[], path = ''): Choice[] => entries.flatMap((entry) => {
  if (!entry || entry === 'line' || 'heading' in entry) return [];
  if ('items' in entry) return flat(entry.items, `${path}${entry.label}: `);
  return [{ ...entry, label: `${path}${entry.label}`.replace(/…$/, '') }];
});
type Choice = Extract<MenuEntry, { run: () => void }>;

const sameName = (label: string): string => (label === 'Nest these clips' ? 'Nest' : label);

/** What a menu offers now, and then what it leaves out here, with the reason. */
function rowsOf(kind: 'clip' | 'track', offered: Choice[], known: Known, more: (entry: Choice) => Partial<Row>): Row[] {
  const names = new Set(offered.map((e) => sameName(e.label)));
  return [
    ...offered.map((e): Row => ({
      id: `${kind}.${sameName(e.label)}`, label: e.label, words: `${kind} ${known[sameName(e.label)]?.[0] ?? ''}`, blocked: e.disabled && (e.why ?? `Not for this ${kind}.`), ...(e.tone === 'ai' ? { ai: true } : {}), run: e.run, ...more(e),
    })),
    ...Object.entries(known).filter(([label]) => !names.has(label)).map(([label, [words, needs]]): Row => ({ id: `${kind}.${label}`, label, words: `${kind} ${words}`, blocked: needs, run: () => {} })),
  ];
}

/** For the selected clips, or for the one under the playhead, which is selected first then. */
function clipMenu(): Entry[] {
  const ids = targets();
  const found = ids[0] ? findClip(getSequence(), ids[0]) : null;
  const offered = found ? flat(clipEntries(found.clip, found.track, ids)).filter((e) => !e.shortcut && !/^(Transition from|Fade or wipe)/.test(e.label)) : [];
  const detail = found && !selectedIds().length ? `On "${found.clip.name}"` : undefined;
  return under('Clip', MousePointerClick, rowsOf('clip', offered, CLIP_MENU, ({ run }) => ({ detail, run: () => {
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

const TIMELINE_WORDS: [RegExp, string][] = [
  [/^New sequence/, 'create timeline vertical square wide landscape portrait'], [/^Copy into another shape/, 'duplicate resize aspect ratio reformat version'], [/^Duplicate/, 'copy sequence version'],
  [/^Shorter/, 'cutdown cut down 30 15 6 seconds make it shorter'], [/^Fill from a table/, 'csv spreadsheet batch data template variables fields'], [/^Update/, 'versions variants bring changes'], [/^Delete/, 'remove sequence'],
];

function timelineMenu(): Entry[] {
  const main = mainTrack(getSequence());
  const gaps = main?.clips.some((c, i, all) => c.start > (i ? clipEnd(all[i - 1]!) : 0));
  const own = flat(sequenceEntries()).filter((e) => e.checked === undefined).map((e): Row => ({
    id: `timeline.${e.label.startsWith('Delete') ? 'delete' : e.label}`, label: e.label.startsWith('Duplicate') ? 'Duplicate this timeline' : e.label, words: `sequence ${TIMELINE_WORDS.find(([name]) => name.test(e.label))?.[1] ?? ''}`, blocked: e.disabled && (e.why ?? 'Not for this timeline.'), run: e.run,
  }));
  return under('Timeline', ListVideo, [
    ...own,
    { id: 'track.gaps', label: 'Close every gap on the main track', words: 'remove spaces black holes ripple', blocked: !gaps && 'The main track has no gaps.', run: () => void run('close_gaps', { trackId: main!.id }) },
    { id: 'track.video', label: 'Add a video track', words: 'layer new', icon: Layers, run: () => void run('add_track', { kind: 'video' }) },
    { id: 'track.audio', label: 'Add an audio track', words: 'layer new sound', icon: Layers, run: () => void run('add_track', { kind: 'audio' }) },
    { id: 'timeline.balance', label: 'Balance everything', detail: 'Voices equally loud, music under speech, effects below the voice.', words: 'sound audio mix mixer loudness volume levels normalise normalize lufs ducking', icon: Gauge, run: balanceNow },
  ]);
}

// ---------------------------------------------------------------------------------------------------------------------
// The AI

const JOBS: [id: string, label: string, words: string][] = [
  ['jobs.pauses', 'Cut out the pauses', 'silence remove delete filler words um uh tighten jump cut'], ['jobs.captions', 'Add captions, or write them again', 'subtitles transcribe automatic'], ['jobs.follow', 'Follow people', 'auto reframe track face crop pan'],
  ['jobs.punch', 'Punch in', 'zoom jump cuts talking head'], ['jobs.beat', 'Cut on the beat', 'music rhythm sync snap'],
];

const making = (group: string, label: string): string => (/^From /.test(label) ? `Make: ${group} ${label.toLowerCase()}` : `Make: ${label.toLowerCase()}`);
/** What the things that can be made are called elsewhere. */
const MADE: Partial<Record<string, string>> = {
  presenter: 'avatar talking head person spokesperson ugc creator', 'image-words': 'picture photo thumbnail', 'image-picture': 'picture product photo change', voiceover: 'text to speech tts narration speaker', 'copy-voice': 'clone', music: 'song track',
  'cut-out': 'background removal remove transparent', sharpen: 'upscale enhance resolution 4k', change: 'restyle replace background', lips: 'lip sync lipsync dub translate', clean: 'noise reduction denoise',
};

const ai = (mode: Mode): Entry[] => [
  ...inEditor(mode, under('With AI', Sparkles, JOBS.map(([id, label, words]) => ({ id, label, words: `automatic ${words}`, ai: true, run: () => {
    select([]);
    showSetting('seq.jobs', id);
  } })))),
  ...inEditor(mode, under('With AI', Sparkles, [{ id: 'jobs.shorter', label: 'Make it shorter', words: 'cutdown version length seconds', ai: true, run: openShorter }])),
  ...under('With AI', Sparkles, GROUPS.flatMap((group) => group.jobs.map((job) => ({
    id: `make.${job.id}`, label: making(group.label.toLowerCase(), job.label), words: `generate generator create new ai ${group.label} ${MADE[job.id] ?? ''} ${job.slots?.references ? 'product photo' : ''}`, ai: true, run: () => on('edit', () => openGenerate({ capability: job.does[0]! })),
  })))),
  ...under('Cut', Scissors, [
    { id: 'cut.paper', label: 'Cut on paper', detail: 'Choose what was said, line by line, and get a timeline from it.', words: 'edit first rough cut transcript interview takes assembly order', run: () => on('edit', () => openPaper()) },
    { id: 'cut.cameras', label: 'One cut from several cameras', detail: 'Lined up by their sound. The picture goes to whoever speaks.', words: 'multicam multi camera sync angle switch podcast', run: () => on('edit', () => openCameras()) },
  ]),
  ...under('With AI', Sparkles, [
    { id: 'ai.ask', label: 'Write to the copilot', words: 'chat assistant claude help question', ai: true, run: () => askCopilot('') },
    { id: 'ai.notes', label: 'Let the copilot do the notes', detail: 'One after the other, and it marks what it has done.', words: 'feedback comments client changes revision work through', ai: true, blocked: !openRemarks(getSequence()).length && 'No note on this timeline is open.', run: () => on('edit', () => askAboutNotes()) },
  ]),
];

// ---------------------------------------------------------------------------------------------------------------------
// The rest of the app

const PAGES: [SettingsPage, string, string, LucideIcon][] = [
  ['keys', 'API keys', 'connect vendor openai claude anthropic elevenlabs fal token account', KeyRound], ['models', 'Models', 'default ai model claude quality thinking', Sparkles], ['spend', 'Spending', 'budget limit cost money price month', BadgeDollarSign],
  ['shortcuts', 'Keyboard', 'shortcuts hotkeys premiere resolve final cut capcut change keys', Keyboard], ['assistants', 'Other assistants', 'claude code desktop mcp connect outside', Bot], ['general', 'This computer', 'folder data ffmpeg version layout reset downloads', Settings2],
];

const ADS = [
  ['product', 'Product', 'offer page brief url'], ['angles', 'Angles', 'ideas'], ['hooks', 'Hooks', 'ideas variations openings first seconds'], ['script', 'Script', 'write words'], ['storyboard', 'Storyboard', 'shots plan scenes'], ['variants', 'Ads', 'versions variations test results posts'],
] as const;
const CLIPS = [['source', 'Recording', ''], ['moments', 'Moments', 'find best'], ['style', 'Style', 'captions look'], ['review', 'Finished clips', 'posts hashtags description publish']] as const;

function places(mode: Mode): Entry[] {
  const { id, name, kind } = getProject();
  const project = { id, name, kind };
  const bring = (folder: boolean) => () => void pickAndImport({ folder }).catch(reportImport);
  const tidy = (what: 'doubles' | 'roles') => () => on('edit', () => {
    openLeft('media');
    tidyUp(what);
  });
  const designs = Object.values(getProject().assets).filter(hasLayers);
  const apart = 'photoshop psd layers layered design designer separate split extract product cut out';
  return [
    ...under('Settings', Settings2, PAGES.map(([page, label, words, icon]) => ({ id: `settings.${page}`, label: `Settings: ${label}`, words: `preferences options ${words}`, icon, run: () => openSettings(page) }))),
    ...under('Go to', AppWindow, [
      ...(mode === 'edit' ? [] : [{ id: 'go.edit', label: 'Editor', words: 'timeline full manual edit', run: () => on('edit', () => {}) }]),
      ...ADS.map(([step, label, words]): Row => ({ id: `ads.${step}`, label: `Ads studio: ${label}`, words: `step advert campaign ${words}`, icon: Megaphone, run: () => on('ads', () => void (getProject().ad.step !== step && run('set_ad_settings', { step }))) })),
      ...CLIPS.map(([step, label, words]): Row => ({ id: `clips.${step}`, label: `Clips studio: ${label}`, words: `step shorts podcast long video ${words}`, icon: Scissors, run: () => on('clips', () => void (getProject().clip.step !== step && run('set_clip_settings', { step }))) })),
      { id: 'go.home', label: 'All projects', words: 'home start open another project close new create duplicate delete template', icon: Home, run: () => go('/') },
    ]),
    ...under('Project', FolderInput, [
      { id: 'project.import', label: 'Import files', words: 'upload add media footage open', icon: Import, run: bring(false) },
      { id: 'project.folder', label: 'Import a folder', words: 'upload add media footage directory', icon: FolderInput, run: bring(true) },
      { id: 'project.link', label: 'Import from a link or a path', words: 'url web address download add media', icon: Link, run: () => on('edit', () => {
        openLeft('media');
        setMedia({ dialog: { type: 'link' } });
      }) },
      { id: 'project.doubles', label: 'Find doubles in the library', detail: 'Files that show or play the same.', words: 'duplicate copy twice same similar takes clean tidy up space media', icon: Copy, run: tidy('doubles') },
      { id: 'project.roles', label: 'Say what each file is', detail: 'B-roll, talking to camera, product and so on.', words: 'sort tag label role describe classify organise organize tidy up media library', icon: Tags, run: tidy('roles') },
      ...designs.slice(0, 8).map((file): Row => ({ id: `project.layers.${file.id}`, label: `Take the layers of "${file.name}" apart`, detail: 'Each layer or group as a picture, and back together on the timeline.', words: apart, icon: Layers, run: () => on('edit', () => {
        openLeft('media');
        setMedia({ dialog: { type: 'layers', id: file.id } });
      }) })),
      ...(designs.length ? [] : [{ id: 'project.layers', label: 'Take the layers of a Photoshop file apart', words: apart, icon: Layers, blocked: 'Import a Photoshop file first.', run: () => {} }]),
      { id: 'project.record', label: 'Record the camera, the screen or a voice', words: 'recording webcam microphone voiceover capture teleprompter', icon: Video, run: record },
      { id: 'project.brand', label: 'Brand kit', detail: 'Logo, colours, fonts and voice, used by titles, captions and the AI.', words: 'branding colors tone spelling words style guide', icon: Palette, run: openBrandKit },
      { id: 'project.product', label: 'Keep this product for the next project', detail: 'Its facts, offer, proof, people and pictures.', words: 'save product library catalogue catalog reuse again other projects ads shelf yours brief', icon: BookmarkPlus, blocked: lacks('product', getProject(), getSequence(), []) ?? false, run: () => saveThis('product') },
      { id: 'project.check', label: 'Check for problems before it goes out', detail: 'The export window lists them.', words: 'review platform rules policy compliance safe zones claims loudness mistakes warnings', icon: ListChecks, run: () => openExport() },
      { id: 'project.show', label: 'Show it to someone', detail: 'One file with finished videos in it. Notes and approvals come back.', words: 'client customer feedback review link approve approval sign off comments send share page html proof', icon: MessageSquareShare, run: () => openPage() },
      { id: 'project.notes', label: 'Notes on this timeline', detail: 'What should change, each at its moment, beside the picture.', words: 'feedback comments client review approval annotations remarks list', icon: MessageSquareText, run: () => on('edit', showNotes) },
      { id: 'project.arrivals', label: 'Add notes that came back', detail: 'A file or a text from somebody you sent a page to.', words: 'client customer feedback comments review approval import read answer paste', icon: Inbox, run: () => openArrivals() },
      { id: 'project.name', label: 'Rename this project', words: 'name title', icon: PenLine, run: () => document.querySelector<HTMLElement>('input[aria-label="Project name"]')?.focus() },
      { id: 'project.version', label: 'Save a version', words: 'snapshot backup history', icon: Copy, run: () => openWindow({ type: 'version', project }) },
      ...flat(versionEntries(project)).map((e): Row => ({ id: `project.${e.label}`, label: e.label === 'Versions' ? 'Versions of this project' : e.label, words: 'project backup snapshot restore history template package archive', icon: Copy, run: e.run })),
    ]),
  ];
}

/** Everything but what is in the project itself. What people do most comes first, because it wins where two fit equally well. */
export const functions = (mode: Mode): Entry[] => [
  ...actions(mode), ...inEditor(mode, [...clipMenu(), ...timelineMenu(), ...trackEntries()]), ...panels(), ...ai(mode), ...inEditor(mode, [...inspector(), ...picture(), ...captions()]), ...places(mode),
];

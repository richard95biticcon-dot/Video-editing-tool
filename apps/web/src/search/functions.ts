/** What the app can do: keys, tools, menus, panels, the AI, settings and the pages of the studios. */
import { clipEnd, findClip, mainTrack, type Clip } from '@cutroom/core';
import { AppWindow, ArrowRight, BadgeDollarSign, Bot, Command, Copy, FolderInput, Gauge, Home, Import, Keyboard, KeyRound, Layers, ListVideo, Megaphone, MonitorCog, MousePointerClick, PanelLeft, Scissors, Settings2, SlidersHorizontal, Sparkles, Video, type LucideIcon } from 'lucide-react';
import { selectedIds, targets } from '../editor/actions';
import { openCameras } from '../editor/cameras/CamerasDialog';
import { hasSound, hasSpeed, isMedia } from '../editor/inspector/clips';
import { openSection } from '../editor/inspector/section';
import { PANELS } from '../editor/panels';
import { GROUPS } from '../editor/panels/generate/jobs';
import { controls } from '../editor/panels/media/SourceViewer';
import { openPaper } from '../editor/paper/PaperDialog';
import { EDITOR_SHORTCUTS, APP_SHORTCUTS } from '../editor/shortcuts';
import { openShorter } from '../editor/shorter/ShorterDialog';
import { clipEntries } from '../editor/timeline/menus';
import { sequenceEntries } from '../editor/timeline/Toolbar';
import { ACTIONS } from '../keys/catalog';
import { go, type Mode } from '../lib/router';
import { record } from '../record';
import { versionEntries } from '../shelf';
import { openWindow } from '../shelf/windows';
import { openSettings, type SettingsPage } from '../state/app';
import { getProject, getSequence, run, select } from '../state/project';
import { useTransport } from '../state/transport';
import { pickAndImport, reportImport } from '../state/uploads';
import { askCopilot, openGenerate, openLeft, setView, useView, type LeftTab } from '../state/view';
import type { MenuEntry } from '../ui';
import { CLIP_MENU } from './clipMenu';
import { inEditor, on, under, type Entry, type Row } from './entries';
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
const flat = (entries: MenuEntry[], path = ''): Extract<MenuEntry, { run: () => void }>[] => entries.flatMap((entry) => {
  if (!entry || entry === 'line' || 'heading' in entry) return [];
  if ('items' in entry) return flat(entry.items, `${path}${entry.label}: `);
  return [{ ...entry, label: `${path}${entry.label}`.replace(/…$/, '') }];
});

const sameName = (label: string): string => (label === 'Nest these clips' ? 'Nest' : label);

/** For the selected clips, or for the one under the playhead, which is selected first then. */
function clipMenu(): Entry[] {
  const ids = targets();
  const found = ids[0] ? findClip(getSequence(), ids[0]) : null;
  const offered = found ? flat(clipEntries(found.clip, found.track, ids)).filter((e) => !e.shortcut && !/^(Transition from|Fade or wipe)/.test(e.label)) : [];
  const names = new Set(offered.map((e) => sameName(e.label)));
  const on = found && !selectedIds().length ? `On "${found.clip.name}"` : undefined;
  return under('Clip', MousePointerClick, [
    ...offered.map((e): Row => ({
      id: `clip.${sameName(e.label)}`, label: e.label, words: `clip ${CLIP_MENU[sameName(e.label)]?.[0] ?? ''}`, detail: on, blocked: e.disabled && (e.why ?? 'Not for this clip.'), ...(e.tone === 'ai' ? { ai: true } : {}),
      run: () => {
        if (!selectedIds().length) select(ids);
        e.run();
      },
    })),
    ...Object.entries(CLIP_MENU).filter(([label]) => !names.has(label)).map(([label, [words, needs]]): Row => ({ id: `clip.${label}`, label, words: `clip ${words}`, blocked: needs, run: () => {} })),
  ]);
}

const TIMELINE_WORDS: [RegExp, string][] = [
  [/^New sequence/, 'create timeline vertical square wide landscape portrait'], [/^Copy into another shape/, 'duplicate resize aspect ratio reformat version'], [/^Duplicate/, 'copy sequence version'],
  [/^Shorter/, 'cutdown cut down 30 15 6 seconds make it shorter'], [/^Fill from a table/, 'csv spreadsheet batch data template'], [/^Update/, 'versions variants bring changes'], [/^Delete/, 'remove sequence'],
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
  ]);
}

// ---------------------------------------------------------------------------------------------------------------------
// Panels and settings

const PANEL_WORDS: Record<LeftTab, string> = {
  media: 'library files footage import bin project browser stock', generate: 'ai make create video image voice music', transcript: 'transcript text based editing words', captions: 'subtitles', text: 'titles headline type font',
  elements: 'shapes graphics stickers logo overlay adjustment', audio: 'music sound effects sfx voiceover record', effects: 'filters looks colour color motion animation presets', transitions: 'transitions dissolve wipe beat cut on',
};

const panels = (): Entry[] => under('Panels', PanelLeft, PANELS.map(({ id, label, icon, ai }) => ({ id: `panel.${id}`, label: `${label} panel`, words: `open show ${PANEL_WORDS[id]}`, icon, ...(ai ? { ai } : {}), run: () => on('edit', () => openLeft(id)) })));

/** Opens a part of the inspector, and what it lies in, and brings it into view. */
function showSetting(...ids: string[]): void {
  setView({ rightTab: 'inspector' });
  ids.forEach((id, i) => openSection(id, i === ids.length - 1));
}

const graded = (clip: Clip): boolean => isMedia(clip) || clip.kind === 'adjustment';
const filmed = (clip: Clip): boolean => clip.kind === 'video' || clip.kind === 'image';
const seen = (clip: Clip): boolean => clip.kind !== 'audio';
const heard = (clip: Clip): boolean => hasSound(getProject(), clip);
/** "color.curves" lies in "color". */
const CLIP_PARTS: [id: string, label: string, words: string, fits: (clip: Clip) => boolean][] = [
  ['frame', 'Position and size', 'transform place scale zoom rotate flip mirror opacity transparency blend mode fit fill', seen], ['frame.crop', 'Crop', 'trim edges cut off', isMedia], ['speed', 'Speed', 'slow motion fast time ramp duration', hasSpeed],
  ['color', 'Colour', 'color grade lumetri correct exposure contrast white balance temperature saturation', graded], ['color.wheels', 'Colour wheels', 'color lift gamma gain shadows midtones highlights', graded], ['color.curves', 'Curves', 'color rgb luma contrast', graded], ['color.hues', 'Hues', 'color hsl secondary single range', graded],
  ['sound', 'Sound', 'volume audio gain fade pan channels', heard], ['sound.repair', 'Repair a voice', 'noise hum echo reverb de-ess compress clean denoise', heard], ['sound.tone', 'Equaliser', 'eq equalizer bass treble tone', heard],
  ['motion', 'Motion', 'animate entrance exit camera ken burns', seen], ['seeing', 'Follow and steady', 'track tracking stabilise stabilize shaky object pin attach', seen], ['seeing.faces', 'Hide faces', 'blur anonymise anonymize privacy censor pixelate', filmed],
  ['effects', 'Effects on this clip', 'filter settings', seen], ['cutout.key', 'Green screen', 'chroma key remove background colour color', filmed], ['cutout.mask', 'Mask', 'shape cut out window circle', isMedia], ['cutout.backdrop', 'Blur or colour behind the picture', 'background backdrop fill black bars', isMedia],
  ['animation', 'Keyframes', 'animation graph curve easing', () => true],
];
const LINE_PARTS: [id: string, label: string, words: string][] = [
  ['seq.frame', 'Frame, size and frame rate', 'resolution aspect ratio fps background colour safe zone'], ['seq.sound', 'Loudness of the whole timeline', 'master volume lufs normalise'],
  ['seq.markers', 'All markers', 'notes chapters to do list'],
];

function inspector(): Entry[] {
  const clips = targets().flatMap((id) => findClip(getSequence(), id)?.clip ?? []);
  return under('Inspector', SlidersHorizontal, [
    ...CLIP_PARTS.map(([id, label, words, fits]): Row => ({
      id: `part.${id}`, label, words: `settings ${words}`, detail: 'Opens its settings', blocked: !clips.length ? 'Select a clip first.' : !clips.every(fits) && 'What is selected does not have this.',
      run: () => {
        if (!selectedIds().length) select(clips.map((c) => c.id));
        showSetting(...new Set([id.split('.')[0]!, id]));
      },
    })),
    ...LINE_PARTS.map(([id, label, words]): Row => ({ id: `part.${id}`, label, words: `sequence settings ${words}`, detail: 'Opens its settings', run: () => {
      select([]);
      showSetting(id);
    } })),
  ]);
}

const SHAPES: [aspect: string, label: string, words: string][] = [['9:16', 'Vertical 9:16', 'portrait reels shorts tiktok stories'], ['4:5', 'Feed 4:5', 'tall instagram facebook'], ['1:1', 'Square 1:1', 'instagram'], ['16:9', 'Wide 16:9', 'landscape youtube horizontal'], ['2:3', 'Pin 2:3', 'pinterest tall']];
const DETAIL = [[1, 'full'], [0.5, 'half'], [0.25, 'quarter']] as const;

function frame(): Entry[] {
  const { width, height } = getSequence();
  const { quality } = useView.getState();
  return under('Frame', MonitorCog, [
    ...SHAPES.map(([aspect, label, words]): Row => {
      const [w, h] = aspect.split(':').map(Number) as [number, number];
      return { id: `shape.${aspect}`, label: `Make the frame ${label.toLowerCase()}`, words: `aspect ratio shape resize ${words}`, detail: w * height === h * width ? 'It is now' : undefined, run: () => void run('set_sequence', { aspect }) };
    }),
    ...DETAIL.map(([value, name]): Row => ({ id: `detail.${name}`, label: `Preview in ${name} detail`, words: 'playback resolution quality proxy faster smooth', icon: Gauge, detail: quality === value ? 'In use' : undefined, run: () => setView({ quality: value }) })),
  ]);
}

// ---------------------------------------------------------------------------------------------------------------------
// The AI

const JOBS: [id: string, label: string, words: string][] = [
  ['jobs.pauses', 'Cut out the pauses', 'silence remove delete filler words um uh tighten jump cut'], ['jobs.captions', 'Add captions, or write them again', 'subtitles transcribe automatic'], ['jobs.follow', 'Follow people', 'auto reframe track face crop pan'],
  ['jobs.punch', 'Punch in', 'zoom jump cuts talking head'], ['jobs.beat', 'Cut on the beat', 'music rhythm sync snap'],
];

const making = (group: string, label: string): string => (/^From /.test(label) ? `Make: ${group} ${label.toLowerCase()}` : `Make: ${label.toLowerCase()}`);

const ai = (mode: Mode): Entry[] => [
  ...inEditor(mode, under('With AI', Sparkles, JOBS.map(([id, label, words]) => ({ id, label, words: `automatic ${words}`, ai: true, run: () => {
    select([]);
    showSetting('seq.jobs', id);
  } })))),
  ...inEditor(mode, under('With AI', Sparkles, [{ id: 'jobs.shorter', label: 'Make it shorter', words: 'cutdown version length seconds', ai: true, run: openShorter }])),
  ...under('With AI', Sparkles, GROUPS.flatMap((group) => group.jobs.map((job) => ({
    id: `make.${job.id}`, label: making(group.label.toLowerCase(), job.label), words: `generate create new ai ${group.label} ${job.slots?.references ? 'product photo' : ''}`, ai: true, run: () => on('edit', () => openGenerate({ capability: job.does[0]! })),
  })))),
  ...under('Cut', Scissors, [
    { id: 'cut.paper', label: 'Cut on paper', detail: 'Choose what was said, line by line, and get a timeline from it.', words: 'first rough cut transcript interview takes assembly order', run: () => on('edit', () => openPaper()) },
    { id: 'cut.cameras', label: 'One cut from several cameras', detail: 'Lined up by their sound. The picture goes to whoever speaks.', words: 'multicam multi camera sync angle switch podcast', run: () => on('edit', () => openCameras()) },
  ]),
  ...under('With AI', Sparkles, [{ id: 'ai.ask', label: 'Write to the copilot', words: 'chat assistant claude help question', ai: true, run: () => askCopilot('') }]),
];

// ---------------------------------------------------------------------------------------------------------------------
// The rest of the app

const PAGES: [SettingsPage, string, string, LucideIcon][] = [
  ['keys', 'API keys', 'connect vendor openai claude anthropic elevenlabs fal token account', KeyRound], ['models', 'Models', 'default ai model claude quality thinking', Sparkles], ['spend', 'Spending', 'budget limit cost money price month', BadgeDollarSign],
  ['shortcuts', 'Keyboard', 'shortcuts hotkeys premiere resolve final cut capcut change keys', Keyboard], ['assistants', 'Other assistants', 'claude code desktop mcp connect outside', Bot], ['general', 'This computer', 'folder data ffmpeg version layout reset downloads', Settings2],
];

const ADS = [['product', 'Product'], ['angles', 'Angles'], ['hooks', 'Hooks'], ['script', 'Script'], ['storyboard', 'Storyboard'], ['variants', 'Ads']] as const;
const CLIPS = [['source', 'Recording'], ['moments', 'Moments'], ['style', 'Style'], ['review', 'Finished clips']] as const;

function places(mode: Mode): Entry[] {
  const { id, name, kind } = getProject();
  const project = { id, name, kind };
  const bring = (folder: boolean) => () => void pickAndImport({ folder }).catch(reportImport);
  return [
    ...under('Settings', Settings2, PAGES.map(([page, label, words, icon]) => ({ id: `settings.${page}`, label: `Settings: ${label}`, words: `preferences options ${words}`, icon, run: () => openSettings(page) }))),
    ...under('Go to', AppWindow, [
      ...(mode === 'edit' ? [] : [{ id: 'go.edit', label: 'Editor', words: 'timeline full manual edit', run: () => on('edit', () => {}) }]),
      ...ADS.map(([step, label]): Row => ({ id: `ads.${step}`, label: `Ads studio: ${label}`, words: 'step advert campaign', icon: Megaphone, run: () => on('ads', () => void (getProject().ad.step !== step && run('set_ad_settings', { step }))) })),
      ...CLIPS.map(([step, label]): Row => ({ id: `clips.${step}`, label: `Clips studio: ${label}`, words: 'step shorts podcast long video', icon: Scissors, run: () => on('clips', () => void (getProject().clip.step !== step && run('set_clip_settings', { step }))) })),
      { id: 'go.home', label: 'All projects', words: 'home start open another project close', icon: Home, run: () => go('/') },
    ]),
    ...under('Project', FolderInput, [
      { id: 'project.import', label: 'Import files', words: 'upload add media footage open', icon: Import, run: bring(false) },
      { id: 'project.folder', label: 'Import a folder', words: 'upload add media footage directory', icon: FolderInput, run: bring(true) },
      { id: 'project.record', label: 'Record the camera, the screen or a voice', words: 'webcam microphone voiceover capture teleprompter', icon: Video, run: record },
      { id: 'project.version', label: 'Save a version', words: 'snapshot backup history', icon: Copy, run: () => openWindow({ type: 'version', project }) },
      ...flat(versionEntries(project)).map((e): Row => ({ id: `project.${e.label}`, label: e.label === 'Versions' ? 'Versions of this project' : e.label, words: 'project backup snapshot restore template package archive', icon: Copy, run: e.run })),
    ]),
  ];
}

/** Everything but what is in the project itself. What people do most comes first, because it wins where two fit equally well. */
export const functions = (mode: Mode): Entry[] => [
  ...actions(mode), ...inEditor(mode, [...clipMenu(), ...timelineMenu()]), ...panels(), ...ai(mode), ...inEditor(mode, [...inspector(), ...frame()]), ...places(mode),
];

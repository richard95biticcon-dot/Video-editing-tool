import { TRANSITIONS, clipEnd, findClip, isReplaceable, soundWithin, touching, type Asset, type Clip, type CommandInput, type Track, type Transition } from '@cutroom/core';
import { canMake } from '../../ai/generate';
import { findMissing } from '../../foreign/store';
import { KEYS, openHelp } from '../../help/store';
import { speedText } from '../../lib/format';
import { againEntries } from '../../macros';
import { noteEntries } from '../../notes/entries';
import { showNotes, startNote } from '../../notes/store';
import { writerOf } from '../../notes/words';
import { saveEntry } from '../../shelf';
import { getProject, getSequence, run, select, setFocus, useProjectStore } from '../../state/project';
import { currentFrame, seek } from '../../state/transport';
import { askCopilot, openGenerate, openLeft, setView, showInLibrary } from '../../state/view';
import { openSearch } from '../../search/store';
import { switchTake } from '../../takes/clip';
import { clipTakes } from '../../takes/entries';
import type { MenuEntry } from '../../ui';
import { openWording } from '../../wording/store';
import { behindEntries } from '../behind';
import { insideEntries } from '../inside';
import { recordingEntries } from '../cameras/actions';
import { partEntries } from '../cameraScreen';
import { openDub } from '../dub/work';
import { askBackground } from '../inspector/Background';
import { markFlaw } from '../inspector/BadSeconds';
import { SPEEDS, isMedia, slowestOf } from '../inspector/clips';
import { changeEntries, voiceEntries } from '../inspector/doors';
import { askNext } from '../inspector/NextShot';
import { typeLength, typeSpeed } from '../inspector/typeInto';
import { musicEntries } from '../musicFit';
import { addCaption } from '../panels/captions/add';
import { askLine } from '../paper/LineDialog';
import { isSpoken } from '../paper/swap';
import { studioEntries } from '../studioVoice';
import { addChapter, addMarker, canPaste, copiedLook, copy, cut, cutMarked, duplicate, extendToPlayhead, freeze, group, join, joinable, markRange, nest, paste, pasteAttributes, remove, selectedIds, selectForward, split, swap, toggleEnabled, toggleMuted, ungroup } from '../actions';
import { meant, pickedWith } from '../pairs';
import { askReplacement } from '../replace';
import { fitInto, matchFrame, partFor } from '../sourceLink';
import { splitEntry } from '../splitScreen';
import { tidyEntries } from '../tidy';
import { titleEntry } from '../titleStyles';
import { openNearest } from '../trim/store';
import { gapAt } from '../where';
import { leadEntries, stepEntries } from './leads';
import { nameMarker } from './naming';
import { frameAt, secondsOf } from './view';

/** What can be taken over of the look of another clip on its own. */
const LOOK: [label: string, what: CommandInput<'paste_attributes'>['what']][] = [
  ['Colour', ['color']], ['Place and size', ['frame', 'crop']], ['Effects', ['effects']], ['Motion', ['motion']], ['Keyframes', ['keyframes']], ['Mask', ['mask']], ['Border, shadow and letters', ['style']], ['Sound', ['audio']],
];
function speedEntries(clip: Clip): MenuEntry[] {
  const slowest = slowestOf(clip, getProject(), getSequence().fps);
  const all = [...new Set([...(slowest === null ? [] : [slowest]), ...SPEEDS])].sort((a, b) => a - b);
  return all.map((speed) => ({
    label: `${speedText(speed)}${speed === slowest ? ', as slow as it stays smooth' : ''}`, checked: !clip.ramp && clip.speed === speed, run: () => void run('set_speed', { clipId: clip.id, speed }),
  }));
}

export const transitionEntries = (choose: (id: string) => void, current?: string): MenuEntry[] =>
  (['Soft', 'Wipe', 'Move', 'Energy'] as const).map((group) => ({
    label: group,
    items: TRANSITIONS.filter((t) => t.group === group).map((t) => ({ label: t.name, checked: t.id === current, run: () => choose(t.id) })),
  }));

function clipMenu(clip: Clip, track: Track): MenuEntry[] {
  const { ids, apart } = pickedWith(getProject(), clip);
  if (!useProjectStore.getState().selection.includes(clip.id)) select(ids, 'replace', apart);
  return clipEntries(clip, track, useProjectStore.getState().selection);
}

/** Needs a model that goes on from a picture. */
const films = (label: string, go: () => void): MenuEntry => ({ label, tone: 'ai', disabled: !canMake('image-to-video'), why: 'This needs a key. Add one in the settings.', run: go });
/** What the AI can do with one clip. Each leads to where the price is. */
const aiEntries = (clip: Clip, track: Track, asset: Asset | undefined): MenuEntry[] => [
  clip.kind === 'video' && asset && clip.speed !== 0 && films('Make the bad seconds again', () => markFlaw(clip)),
  isMedia(clip) && !!touching(track, clip) && films('Film a shot up to the next clip', () => askNext(clip, true)),
  isMedia(clip) && films('Film on from its last picture', () => askNext(clip, false)),
  ...changeEntries(clip),
  ...voiceEntries(clip),
  !!clip.line && { label: 'Say this line differently', tone: 'ai', run: () => openDub({ clipId: clip.id }) },
];

/** What can be done with a selected clip and whatever is selected with it. The command search offers the same. */
export function clipEntries(clip: Clip, track: Track, ids: string[]): MenuEntry[] {
  const project = getProject();
  // A shot and the sound beside it are one thing.
  const { clips, heard } = meant(project, ids, useProjectStore.getState().apart);
  const sounds = heard.flat();
  const [own, spoken] = [clips, sounds].map((list) => list.map((c) => c.id)) as [string[], string[]];
  const many = clips.length > 1;
  const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
  const at = currentFrame();
  const inside = at > clip.start && at < clipEnd(clip);
  const timed = clip.kind === 'video' || clip.kind === 'audio' || clip.kind === 'sequence';
  const { index } = findClip(getSequence(), clip.id)!;
  const previous = track.clips[index - 1];
  const joined = !!previous && clipEnd(previous) === clip.start;
  const copied = copiedLook();
  const takes = [
    !!clip.takes && { label: 'Next take', shortcut: 'edit.take-on', run: () => switchTake() },
    !!clip.takes && { label: 'Previous take', shortcut: 'edit.take-back', run: () => switchTake(true) },
    !many && clipTakes(clip, asset),
  ].filter((entry) => !!entry);
  return [
    { label: 'Split at playhead', shortcut: 'edit.split', disabled: !inside, why: 'The playhead is not inside this clip.', run: () => split() },
    joinable().length > 0 && { label: 'Join clips', shortcut: 'edit.join', run: join },
    { label: 'Trim', clear: true, items: [
      { label: 'Trim with both pictures of the cut', shortcut: 'edit.trim', run: openNearest },
      { label: 'Set how long it lasts', shortcut: 'edit.length', run: typeLength },
      { label: 'Bring the nearest edge to the playhead', shortcut: 'edit.extend', disabled: at === clip.start || at === clipEnd(clip), why: 'An edge is already at the playhead.', run: extendToPlayhead },
      ...(many ? [] : [...leadEntries(clip, track), ...stepEntries(sounds)]),
    ] },
    { label: 'Copy', shortcut: 'edit.copy', run: () => void copy() },
    { label: 'Cut', shortcut: 'edit.cut', run: cut },
    { label: 'Duplicate', shortcut: 'edit.duplicate', run: duplicate },
    isReplaceable(clip) && { label: 'Replace…', run: () => void askReplacement([clip.id, ...ids.filter((id) => id !== clip.id)]) },
    isSpoken(project, getSequence(), ids) && { label: 'Another line…', run: () => askLine(ids) },
    !copied || ids.includes(copied.id) ? { label: 'Paste look', shortcut: 'edit.paste-look', disabled: true, why: 'Copy another clip first.', run() {} } : { label: 'Paste look', items: [
      { label: 'All of it', shortcut: 'edit.paste-look', run: () => pasteAttributes() }, 'line',
      ...LOOK.map(([label, what]) => ({ label, run: () => pasteAttributes(what) })),
    ] },
    ...againEntries(),
    'line',
    { label: 'With AI', tone: 'ai', clear: true, items: [...(many ? [] : aiEntries(clip, track, asset)), isMedia(clip) && { label: 'Background sound', tone: 'ai', run: () => askBackground(own) }, { label: 'Ask the AI about this clip', tone: 'ai', run: () => askCopilot('') }] },
    timed && !many && { label: 'Speed', items: [
      ...speedEntries(clip),
      'line',
      { label: 'Reverse', checked: clip.reversed, run: () => void run('set_speed', { clipId: clip.id, reversed: !clip.reversed }) },
      { label: 'Type it in', shortcut: 'edit.speed', run: typeSpeed },
    ] },
    clip.kind === 'video' && !many && { label: 'Freeze this frame', shortcut: 'edit.freeze', disabled: !inside, why: 'The playhead is not inside this clip.', run: freeze },
    soundWithin(clip, project.assets) && !many && { label: 'Detach audio', shortcut: 'edit.detach', run: () => void run('detach_audio', { clipId: clip.id }) },
    ...recordingEntries(clip, own),
    partEntries(own),
    splitEntry(own),
    titleEntry(clips),
    !!clip.text && !many && { label: 'Find and replace its words…', shortcut: 'app.wording', run: () => openWording(clip.text!.text) },
    ...behindEntries(clips),
    ...insideEntries(clips),
    ...tidyEntries(clips),
    clip.kind !== 'audio' && { label: joined ? 'Transition from previous clip' : 'Fade or wipe in', items: transitionEntries((type) => void run('set_transition', { clipIds: clips.filter((c) => c.kind !== 'audio').map((c) => c.id), type }), clip.transitionIn?.type) },
    clip.kind === 'audio' && joined && !many && { label: 'Blend with the clip before', checked: !!clip.transitionIn, run: () => void run('set_transition', { clipIds: [clip.id], type: clip.transitionIn ? null : 'dissolve' }) },
    clip.kind === 'audio' && { label: 'Loop', checked: clip.loop !== undefined, run: () => void run('loop_sound', { clipIds: ids.filter((id) => findClip(getSequence(), id)?.clip.kind === 'audio'), on: clip.loop === undefined }) },
    ...studioEntries(spoken),
    ...musicEntries(spoken),
    'line',
    clips.length === 2 && (clips[0]!.kind === 'audio') === (clips[1]!.kind === 'audio') && { label: 'Swap places', run: () => swap() },
    many && { label: 'Group', shortcut: 'edit.group', run: group },
    many && { label: 'Link', shortcut: 'edit.link', run: () => void run('link_clips', { clipIds: ids, action: 'link' }) },
    !!clip.linkId && { label: 'Unlink', shortcut: 'edit.link', run: () => void run('link_clips', { clipIds: ids, action: 'unlink' }) },
    !!clip.groupId && { label: 'Ungroup', shortcut: 'edit.ungroup', run: ungroup },
    track.kind === 'video' && { label: many ? 'Nest these clips' : 'Nest', shortcut: 'edit.nest', run: nest },
    !!clip.sequenceId && { label: 'Open nested sequence', run: () => void run('activate_sequence', { sequenceId: clip.sequenceId! }) },
    !!clip.sequenceId && !many && { label: 'Take it apart', run: () => { const made = run('unnest_clip', { clipId: clip.id }); if (made) select(made.output.newClipIds); } },
    saveEntry(ids.flatMap((id) => findClip(getSequence(), id)?.clip ?? [])),
    'line',
    asset && !many && { label: 'Its file', clear: true, items: [
      { label: 'Show this frame in its file', shortcut: 'edit.match', disabled: at < clip.start || at >= clipEnd(clip), why: 'The playhead is not on this clip.', run: matchFrame },
      { label: 'Show in media library', run: () => showInLibrary(asset.id) },
    ] },
    asset?.status === 'offline' && { label: 'Find missing files…', run: findMissing },
    takes.length > 1 ? { label: 'Takes', clear: true, items: takes } : takes[0],
    asset?.hasTranscript && !many && { label: 'Edit by transcript', run: () => openLeft('transcript') },
    'line',
    { label: 'Select everything after', run: () => selectForward(clip, null) },
    { label: clip.enabled ? 'Turn off' : 'Turn on', shortcut: 'edit.enable', run: toggleEnabled },
    sounds.length > 0 && { label: sounds[0]!.audio.muted ? 'Unmute' : 'Mute', shortcut: 'edit.mute', run: toggleMuted },
    { label: 'Delete', shortcut: 'edit.delete', tone: 'danger', run: () => remove(false) },
    { label: 'Delete and close gap', shortcut: 'edit.ripple-delete', tone: 'danger', run: () => remove(true) },
  ];
}

function gapMenu(track: Track | undefined, frame: number): MenuEntry[] {
  const before = track?.clips.filter((c) => clipEnd(c) <= frame).at(-1);
  const after = track?.clips.find((c) => c.start > frame);
  const gap = track && after ? { start: secondsOf(before ? clipEnd(before) : 0), end: secondsOf(after.start) } : null;
  const slot = track && gapAt(track, frame);
  const source = track && partFor(track);
  return [
    track?.role === 'captions' && { label: 'Write a caption here', disabled: track.locked, why: 'This track is locked.', run: () => void addCaption(secondsOf(frame)) },
    { label: 'Paste here', shortcut: 'edit.paste', disabled: !canPaste(), why: 'Copy a clip first.', run: () => {
      seek(frame);
      paste();
    } },
    gap && track && { label: 'Close this gap', disabled: track.locked, run: () => void run('move_clips', { clipIds: track.clips.filter((c) => c.start >= after!.start).map((c) => c.id), by: gap.start - gap.end }) },
    gap && { label: 'Close this gap on every track', run: () => void run('delete_ranges', { ranges: [gap], includeMusic: true }) },
    slot && source && { label: `Fit "${source.name}" into this gap`, disabled: track.locked, why: 'This track is locked.', run: () => fitInto(slot, source) },
    'line',
    { label: 'Add title here', run: () => {
      seek(frame);
      openLeft('text');
    } },
    { label: 'Add marker here', run: () => {
      seek(frame);
      addMarker();
    } },
    { label: 'Begin a chapter here', run: () => addChapter(secondsOf(frame)) },
    { label: 'Write a note here', run: () => {
      seek(frame);
      startNote();
    } },
    { label: 'Fill this space with AI', tone: 'ai', run: () => {
      seek(before ? clipEnd(before) : after ? 0 : frame);
      openGenerate({ capability: 'text-to-video', ...(gap ? { params: { seconds: Math.round((gap.end - gap.start) * 10) / 10 } } : {}) });
    } },
  ];
}

function transitionMenu(clip: Clip, where: 'start' | 'end', transition: Transition): MenuEntry[] {
  const set = (fields: Partial<Parameters<typeof run<'set_transition'>>[1]>) => void run('set_transition', { clipIds: [clip.id], type: transition.type, where, ...fields });
  setFocus({ type: 'transition', clipId: clip.id, where });
  const kinds: MenuEntry[] = clip.kind === 'audio' ? [] : [...transitionEntries((type) => set({ type }), transition.type), 'line'];
  const { track, index } = findClip(getSequence(), clip.id)!;
  const before = where === 'start' ? track.clips[index - 1] : undefined;
  return [
    { heading: clip.kind === 'audio' ? 'Blend' : 'Transition' },
    ...kinds,
    where === 'start' && { label: 'Centre on the cut', checked: transition.align === 'center', run: () => set({ align: 'center' }) },
    where === 'start' && { label: 'Start at the cut', checked: transition.align === 'start', run: () => set({ align: 'start' }) },
    where === 'start' && { label: 'End at the cut', checked: transition.align === 'end', run: () => set({ align: 'end' }) },
    'line',
    before && isMedia(before) && touching(track, before) === clip && films('Film a shot in its place', () => askNext(before, true)),
    { label: 'Use on every cut of this track', run: () => void run('set_transition', { trackId: track.id, type: transition.type, params: transition.params, seconds: secondsOf(transition.duration) }) },
    { label: 'Remove', tone: 'danger', run: () => set({ type: null }) },
  ];
}

const MARKERS = [['note', 'Note'], ['chapter', 'Chapter'], ['beat', 'Beat'], ['todo', 'To do']] as const;

function markerMenu(id: string): MenuEntry[] {
  const marker = getSequence().markers.find((m) => m.id === id);
  if (!marker) return [];
  setFocus({ type: 'marker', id });
  if (marker.feedback) return [{ heading: `${writerOf(marker.feedback)}: ${marker.feedback.text.slice(0, 60)}` }, { label: 'Show the notes', run: showNotes }, ...noteEntries(marker)];
  return [
    { heading: marker.name || 'Marker' },
    { label: marker.name ? 'Give it another name' : 'Name it', run: () => nameMarker(id) },
    { label: 'Edit in the inspector', run: () => setView({ rightTab: 'inspector' }) },
    { label: 'Kind', items: MARKERS.map(([kind, label]) => ({ label, checked: marker.kind === kind, run: () => void run('set_marker', { markerId: id, kind }) })) },
    { label: 'Delete', tone: 'danger', run: () => void run('remove_markers', { markerIds: [id] }) },
    { label: 'Delete all markers', tone: 'danger', run: () => void run('remove_markers', {}) },
  ];
}

const rulerMenu = (frame: number): MenuEntry[] => {
  const { inPoint, outPoint } = getSequence();
  const unmarked = inPoint === null && outPoint === null;
  return [
    { label: 'Set in point here', shortcut: 'edit.mark-in', run: () => void run('set_range', { in: secondsOf(frame) }) },
    { label: 'Set out point here', shortcut: 'edit.mark-out', run: () => void run('set_range', { out: secondsOf(frame) }) },
    { label: 'Clear in and out', shortcut: 'edit.mark-clear', disabled: unmarked, why: 'Neither is set.', run: () => markRange('clear') },
    // The key means what is selected, as long as something is.
    { label: 'Cut out what is marked', ...(selectedIds().length ? {} : { shortcut: 'edit.ripple-delete' }), disabled: unmarked, why: 'Set an in point and an out point first.', run: () => cutMarked() },
    'line',
    { label: 'Add marker here', shortcut: 'edit.marker', run: () => void run('add_marker', { at: secondsOf(frame) }) },
    { label: 'Begin a chapter here', run: () => addChapter(secondsOf(frame)) },
    { label: 'Write a note here', shortcut: 'edit.note', run: () => {
      seek(frame);
      startNote();
    } },
    { label: 'Find anything', shortcut: 'app.search', run: openSearch },
    { label: 'Keyboard shortcuts', shortcut: 'app.keys', run: () => openHelp(KEYS) },
  ];
};

/** One menu serves the whole timeline: what it offers depends on what was under the pointer. */
export function menuFor(target: HTMLElement, clientX: number, trackMenu: (track: Track) => MenuEntry[]): MenuEntry[] {
  const seq = getSequence();
  const closest = (name: string) => target.closest<HTMLElement>(`[data-${name}]`);
  const header = closest('track-header');
  if (header) return trackMenu(seq.tracks.find((t) => t.id === header.dataset.trackHeader)!);
  const marker = closest('marker');
  if (marker) return markerMenu(marker.dataset.marker!);
  if (closest('ruler')) return rulerMenu(frameAt(clientX));
  const transition = closest('transition');
  if (transition) {
    const { clip } = findClip(seq, transition.dataset.transition!)!;
    const where = transition.dataset.where as 'start' | 'end';
    return transitionMenu(clip, where, (where === 'start' ? clip.transitionIn : clip.transitionOut)!);
  }
  const clip = closest('clip');
  if (clip) {
    const found = findClip(seq, clip.dataset.clip!)!;
    return clipMenu(found.clip, found.track);
  }
  return gapMenu(seq.tracks.find((t) => t.id === closest('track')?.dataset.track), frameAt(clientX));
}

/** Several shots in one frame: who shares it, and what the menu, the inspector and the library change about that. */
import {
  canShare, clipEnd, exactFps, findClip, heardWith, knownMatch, MOST_AT_ONCE, pictureSize, showOneMoment, soundsOf, soundWithin, splitOf, standsAlone, type Asset, type Clip, type ClipLocation,
  type CommandInput, type Split, type SplitLayout,
} from '@cutroom/core';
import { pickAssets } from '../kit';
import { toast } from '../state/app';
import { getProject, getSequence, liveEdit, run, runTogether, select, useProjectStore } from '../state/project';
import { clipUnderPlayhead, currentFrame, currentSeconds, seek } from '../state/transport';
import type { MenuEntry } from '../ui';
import { camerasOf } from './cameras/actions';
import { frameLater } from './cameras/later';
import { openSection } from './inspector/section';
import { mayTalk } from './paper/lines';

export const SECTION = 'split-screen';
export const LAYOUTS: { value: SplitLayout; label: string }[] = [
  { value: 'stack', label: 'Above each other' }, { value: 'columns', label: 'Side by side' }, { value: 'grid', label: 'In a grid' }, { value: 'corner', label: 'Small in the corner' },
];
/** A grid of two is one of the other layouts. */
export const layoutsFor = (count: number) => LAYOUTS.filter((l) => l.value !== 'grid' || count > 2);

type Change = Omit<CommandInput<'split_screen'>, 'clipIds'>;

const placesOf = (ids: readonly string[]): ClipLocation[] => ids.flatMap((id) => findClip(getSequence(), id) ?? []);
const meets = (a: Clip, b: Clip): boolean => a.start < clipEnd(b) && clipEnd(a) > b.start;
/** Its size has to be known: that of a picture which is still being made is not. */
const canJoin = ({ clip }: ClipLocation): boolean => canShare(clip) && !!pictureSize(getProject(), clip);

/** The frame that all of these shots share. Null when they do not. */
export function splitWith(ids: readonly string[]): Split | null {
  const split = ids[0] ? splitOf(getProject(), getSequence(), ids[0]) : null;
  return split && ids.every((id) => split.parts.some((p) => p.clip.id === id)) ? split : null;
}

/** Whether these are cameras that filmed one moment. Then nobody wants to see them one after the other, and to hear one is enough. */
export const areCameras = ({ parts }: Split): boolean => showOneMoment(getProject(), parts.map((p) => p.clip));

/** The first one has the first part: the lowest of those that lie over each other, else the first in time. Those that share a frame already stay beside each other. */
function inOrder(places: readonly ClipLocation[]): string[] {
  const { tracks } = getSequence();
  const frames = new Map<string, ClipLocation[]>();
  for (const at of places) {
    const parts = splitWith([at.clip.id])?.parts ?? [at];
    frames.set(parts[0]!.clip.id, parts);
  }
  const each = [...frames.values()].map((parts) => ({ ids: parts.map((p) => p.clip.id), clip: parts[0]!.clip, row: tracks.findIndex((t) => t.id === parts[0]!.track.id) }));
  const over = each.some((a) => each.some((b) => a !== b && meets(a.clip, b.clip)));
  return each.sort((a, b) => (over ? a.row - b.row : 0) || a.clip.start - b.clip.start).flatMap((frame) => frame.ids);
}

/** Who joins a shot when nobody else was chosen: what covers it or is covered by it, or the one after it, or before it. A logo in a corner is none of them. */
function companyOf({ clip, track, index }: ClipLocation): ClipLocation | undefined {
  const seq = getSequence();
  const fills = (at: ClipLocation): boolean => canJoin(at) && standsAlone(at.clip, pictureSize(getProject(), at.clip)!, seq);
  const over = seq.tracks.filter((t) => t.kind === 'video' && t.id !== track.id && !t.locked && !t.hidden)
    .flatMap((t) => t.clips.map((c, i) => ({ clip: c, track: t, index: i }))).filter((at) => meets(at.clip, clip) && fills(at));
  const shared = (at: ClipLocation): number => Math.min(clipEnd(at.clip), clipEnd(clip)) - Math.max(at.clip.start, clip.start);
  const beside = [index + 1, index - 1].flatMap((i) => (track.clips[i] ? [{ clip: track.clips[i], track, index: i }] : []));
  return over.sort((a, b) => shared(b) - shared(a))[0] ?? beside.find(canJoin);
}

/** Everybody who is in the frame once these share it, the first one first. One shot on its own takes the one beside it along. */
function everybody(ids: readonly string[]): string[] {
  const split = splitWith(ids);
  if (split) return split.parts.map((p) => p.clip.id);
  const places = placesOf(ids).filter(canJoin);
  const company = places.length === 1 ? companyOf(places[0]!) : undefined;
  return inOrder(company ? [...places, company] : places);
}

/** Runs the edit, and keeps selected what was: the large one of a corner comes down to the lowest place, and is another clip there. */
function change(clipIds: string[], order: readonly string[], wanted: Change): boolean {
  const how = { group: `${SECTION} ${Date.now()}`, groupTitle: 'Split screen' };
  const made = run('split_screen', { clipIds, ...wanted }, how);
  if (!made) return false;
  if ('inTheMiddle' in made.output && made.output.inTheMiddle) frameLater(made.output.inTheMiddle, how);
  const [first, second] = ('splits' in made.output && made.output.splits) || [];
  const now = first && !second && first.parts.length === order.length ? first.parts.map((p) => p.clipId) : order;
  const { selection, apart } = useProjectStore.getState();
  select(selection.map((id) => now[order.indexOf(id)] ?? id), 'replace', apart);
  // Shots that were brought together can be somewhere else than the playhead.
  const { fps } = getSequence();
  const [frame, start, end] = [currentFrame(), Math.round((first?.start ?? 0) * exactFps(fps)), Math.round((first?.end ?? Infinity) * exactFps(fps))];
  if (frame < start || frame >= end) seek(start);
  return true;
}

/** Lets shots share the frame, changes how they do, or takes them apart. */
export function arrange(ids: readonly string[], wanted: Change): void {
  const [split, order] = [splitWith(ids), everybody(ids)];
  if (change(split ? [ids[0]!] : order, order, wanted)) openSection(SECTION, !split);
}

/** For sliders. */
export const arrangeLive = (clipId: string, wanted: Change): void => liveEdit(`${SECTION} ${Object.keys(wanted).join()} ${clipId}`, [{ name: 'split_screen', input: { clipIds: [clipId], ...wanted } }]);

/** Lets a shot change places with the one before it. */
export function moveForward({ parts }: Split, index: number): void {
  const order = parts.map((p) => p.clip.id);
  const moved = order.map((id, i) => (i === index - 1 ? order[index]! : i === index ? order[index - 1]! : id));
  change(moved, moved, {});
}

/** What a recorder took down while these cameras ran, which is heard for all of them. */
export const recorderBeside = ({ parts }: Split): Clip[] => {
  const cameras = new Set(parts.map((p) => p.clip.assetId));
  return areCameras({ look: null, parts }) ? heardWith(getProject(), getSequence(), parts[0]!.clip).flatMap(({ clip }) => (cameras.has(clip.assetId) ? [] : [clip])) : [];
};

/** The clips a shot is heard through: its own sound, or that beside it. */
export function heardThrough(clip: Clip): Clip[] {
  const { assets } = getProject();
  const beside = soundsOf(getSequence(), assets, clip).map((s) => s.clip);
  return beside.length ? beside : clip.kind === 'sequence' || soundWithin(clip, assets) || (clip.audio.muted && assets[clip.assetId ?? '']?.hasAudio) ? [clip] : [];
}

// ---------------------------------------------------------------------------------------------------------------------
// From files

/** The seconds a picture is shown for when no film beside it says how long. */
const STILL = 4;

/** The shot that a file from the library can be shown beside: the selected one, or the one at the playhead. */
export function shotHere(): Clip | null {
  const clip = clipUnderPlayhead(canShare);
  const at = clip && findClip(getSequence(), clip.id);
  return at && canJoin(at) && !at.track.locked ? clip : null;
}

/** How many files can join a shot, or be shown together without one. */
const roomBeside = (shot: Clip | null): number => MOST_AT_ONCE - (shot ? (splitWith([shot.id])?.parts.length ?? 1) : 0);

/** The seconds of the first of these cameras during which all of them ran. Null when they are not known to have filmed the same event. */
function whileAllRan([first, ...others]: readonly Asset[]): { from: number; duration: number } | null {
  const ran = others.map((a) => ({ match: a.kind === 'video' && a.id !== first!.id ? knownMatch(getProject(), first!.id, a.id) : null, duration: a.duration }));
  if (first?.kind !== 'video' || ran.some((r) => !r.match)) return null;
  const from = Math.max(0, ...ran.map(({ match }) => match!.offset));
  const duration = Math.min(first.duration, ...ran.map(({ match, duration: long }) => match!.offset + long * match!.pace)) - from;
  return duration > 1 ? { from, duration } : null;
}

/** Shows files at the same time: beside a shot that is there already, or by themselves at the playhead. Of several who talk the first is heard. */
export function showFiles(assetIds: readonly string[], layout: SplitLayout | undefined, shot: Clip | null = null): void {
  const { assets } = getProject();
  const files = assetIds.flatMap((id) => assets[id] ?? []);
  const fps = exactFps(getSequence().fps);
  // Cameras of one event show the same moment, whenever each of them was switched on, and what is heard stays as it is.
  const cameras = shot ? files.filter((a) => camerasOf(shot).some((c) => c.asset.id === a.id && c.ran && !c.on)) : [];
  const event = shot ? null : whileAllRan(files);
  // Somebody who is known to talk is heard to the end. Otherwise the shortest film says when it is over.
  const said = files.find((a) => useProjectStore.getState().transcripts[a.id]?.words.length);
  const talker = shot ? undefined : (said ?? files.find(mayTalk));
  const films = files.filter((a) => a.kind === 'video').map((a) => a.duration);
  const [at, length] = shot ? [shot.start / fps, shot.duration / fps] : [currentSeconds(), said?.duration ?? (films.length ? Math.min(...films) : STILL)];
  let ids: string[] = [];
  let later = (): void => {};
  const done = runTogether('Split screen', (options) => {
    const there = shot && (splitWith([shot.id])?.parts.map((p) => p.clip.id) ?? [shot.id]);
    const [made, middle]: [string[], string[]] = [[], []];
    for (const a of files) {
      const lead = event ? made[0] : cameras.includes(a) ? shot!.id : undefined;
      if (lead) {
        const { output } = run('show_camera', { assetId: a.id, clipIds: [lead], beside: true }, options)!;
        made.push(output.clipIds[0]!);
        middle.push(...(output.inTheMiddle ?? []));
      } else {
        const lasts = event ?? { duration: Math.min(length, a.kind === 'video' ? a.duration : Infinity) };
        made.push(run('add_clip', { assetId: a.id, at, ...lasts, role: made.length || shot ? 'broll' : 'main', mode: 'place' }, options)!.output.clipId);
      }
    }
    if (middle.length) later = () => frameLater(middle, options);
    ids = [...(there ?? []), ...made];
    const heard = event || (files.length === cameras.length && cameras.length) ? undefined : (shot?.id ?? made[talker ? files.indexOf(talker) : -1]);
    const { output } = run('split_screen', { clipIds: ids, ...(layout && { layout }), ...(heard && { heard: [heard] }) }, options)!;
    if ('splits' in output && output.splits?.[0]) ids = output.splits[0].parts.map((p) => p.clipId);
  });
  if (!done) return;
  select(ids);
  openSection(SECTION, true);
  later();
  const silent = event ? [] : files.filter((a) => a.hasAudio && a !== talker && !cameras.includes(a));
  if (silent.length && (shot || talker)) toast(`Only "${shot?.name ?? talker!.name}" is heard.`, { detail: 'Turn the sound of the others on in the inspector, under Split screen.' });
}

/** The size of what is still on its way is not known. */
const isShown = (a: Asset): boolean => (a.kind === 'video' || a.kind === 'image') && a.status === 'ready' && !!a.width && !!a.height;

/** For files in the library: several at the same time, or one beside the shot that is there. Nothing where that cannot be. */
export function filesEntry(files: readonly Asset[]): { label: string; items: MenuEntry[] } | null {
  const shot = files.length === 1 ? shotHere() : null;
  const count = files.length + (shot ? MOST_AT_ONCE - roomBeside(shot) : 0);
  if (!files.every(isShown) || count < 2 || count > MOST_AT_ONCE) return null;
  return { label: shot ? `Show beside "${shot.name}"` : 'Show at the same time', items: layoutsFor(count).map(({ value, label }) => ({ label, run: () => showFiles(files.map((a) => a.id), value, shot) })) };
}

/** The shots that are selected share the frame. Otherwise the person chooses files for the shot at the playhead, or to show together. */
export async function askTogether(layout?: SplitLayout): Promise<void> {
  const { selection } = useProjectStore.getState();
  if (splitWith(selection) || placesOf(selection).filter(canJoin).length > 1) return arrange(selection, layout ? { layout } : {});
  const shot = shotHere();
  const room = roomBeside(shot);
  if (!room) return void toast(`${MOST_AT_ONCE} shots are in this frame already.`, { detail: 'More would be too small to look at.' });
  const files = await pickAssets({
    title: shot ? `What is shown beside "${shot.name}"?` : 'What is shown at the same time?', about: shot ? (room > 1 ? `Up to ${room} videos or pictures.` : 'One video or picture.') : `2 to ${room} videos or pictures. They start at the playhead.`,
    kinds: ['video', 'image'], multiple: true, fits: isShown,
  });
  if (!files.length) return;
  // Choosing takes a while, and the shot can be gone meanwhile.
  const still = shot && findClip(getSequence(), shot.id)?.clip;
  if (files.length > room || (!still && files.length < 2)) return void toast(files.length > room ? `Up to ${room} fit there.` : 'It takes two to share the frame.', { detail: 'Choose again.' });
  showFiles(files, layout, still ?? null);
}

export function splitEntry(ids: string[]): MenuEntry {
  const [split, count] = [splitWith(ids), everybody(ids).length];
  if (count < 2) return false;
  return {
    label: 'Split screen', items: [
      ...layoutsFor(count).map(({ value, label }) => ({ label, checked: split?.look?.layout === value, run: () => arrange(ids, { layout: value }) })),
      split && 'line',
      // Which of the cameras is seen alone is chosen in the menu of the cameras.
      split && !areCameras(split) && { label: 'One after the other', run: () => arrange(ids, { layout: 'row' }) },
      split && { label: 'Over each other', run: () => arrange(ids, { layout: 'over' }) },
    ],
  };
}

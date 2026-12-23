/** Putting transitions on cuts, changing them and taking them off. */
import { clipEnd, exactFps, framesToSeconds, secondsToFrames, transitionDef, type Clip, type CommandInput } from '@cutroom/core';
import { useMemo, useRef } from 'react';
import { withKeys } from '../../../lib/shortcuts';
import { toast } from '../../../state/app';
import { getSequence, liveEdit, run, runEdits, runTogether, setFocus, useProjectStore, useSequence, type Edit } from '../../../state/project';
import { currentFrame, getPlayer, seek, useTransport } from '../../../state/transport';
import { useSelectedClips } from '../../properties';
import { currentCut, cutsOf, edgeOf, joined, picturesOf, sameCut, selectedCuts, transitionOf, type Cut } from './cuts';
import { setCuts, sinceChosen, useCuts, type Scope } from './store';

/** The cut that is meant right now. While the video plays the answer stays what it was. */
export function useCurrentCut(): Cut | null {
  const seq = useSequence((s) => s);
  const focus = useProjectStore((s) => s.focus);
  const selection = useProjectStore((s) => s.selection);
  const stepped = useCuts((s) => s.stepped);
  const held = useRef('');
  // In words, so that the panel is not drawn again with every step of the playhead.
  const key = useTransport(({ playing, frame }) => {
    if (playing && held.current) return held.current;
    const stays = stepped && !focus && stepped.at === frame && selection.length === 1 && selection[0] === stepped.clipId;
    const cut = stays ? stepped : currentCut(seq, focus, selection, frame, sinceChosen());
    held.current = cut ? `${cut.clipId} ${cut.where}` : '';
    return held.current;
  });
  return useMemo(() => {
    const [id, where] = key.split(' ') as [string, Cut['where']];
    for (const track of picturesOf(seq)) {
      const index = track.clips.findIndex((c) => c.id === id);
      if (index >= 0) return edgeOf(track, index, where);
    }
    return null;
  }, [key, seq]);
}

/** The cuts a click on a card changes. None for a new cut at the playhead, which does not exist yet. */
export function useAimedCuts(scope: Scope, cut: Cut | null): Cut[] {
  const seq = useSequence((s) => s);
  const clips = useSelectedClips();
  return useMemo(() => {
    if (scope === 'playhead') return [];
    if (scope === 'track') return cut ? cutsOf(cut.track) : [];
    return clips.length > 1 ? selectedCuts(seq, clips.map((c) => c.id)) : cut ? [cut] : [];
  }, [scope, cut, seq, clips]);
}

type Fields = Omit<CommandInput<'set_transition'>, 'clipIds' | 'trackId' | 'where' | 'type'>;

/** The same change to each of these transitions, whatever type they are. */
function changes(cuts: Cut[], fields: Fields): Edit[] {
  const alike = new Map<string, Cut[]>();
  for (const cut of cuts) {
    const type = transitionOf(cut)?.type;
    if (type) alike.set(`${type} ${cut.where}`, [...(alike.get(`${type} ${cut.where}`) ?? []), cut]);
  }
  return [...alike.values()].map((group) => ({ name: 'set_transition', input: { clipIds: group.map((c) => c.clipId), where: group[0]!.where, type: transitionOf(group[0]!)!.type, ...fields } as CommandInput<'set_transition'> }));
}

export const adjust = (key: string, cuts: Cut[], fields: Fields): void => liveEdit(`transitions ${key} ${cuts.map((c) => c.clipId).join()}`, changes(cuts, fields));

export const hasType = (cuts: Cut[], type: string | null): boolean => cuts.length > 0 && cuts.every((cut) => (transitionOf(cut)?.type ?? null) === type);

/** A length somebody chose on purpose is kept when another transition is tried in its place. */
function ownLength(cuts: Cut[]): { seconds?: number } {
  const { fps } = getSequence();
  const now = cuts[0] && transitionOf(cuts[0]);
  return now && now.duration !== secondsToFrames(transitionDef(now.type)?.seconds ?? 0, fps) ? { seconds: framesToSeconds(now.duration, fps) } : {};
}

function put(cuts: Cut[], type: string | null): void {
  const next = hasType(cuts, type) ? null : type;
  const input = (where: Cut['where']) => ({ clipIds: cuts.filter((c) => c.where === where).map((c) => c.clipId), where, type: next, ...(next ? ownLength(cuts) : {}) }) as CommandInput<'set_transition'>;
  const edits = (['start', 'end'] as const).map(input).filter((i) => i.clipIds!.length).map((i): Edit => ({ name: 'set_transition', input: i }));
  const [only] = edits;
  // One edit goes through `run`, because that also says so when there is too little footage around a cut.
  if (edits.length === 1 && only!.name === 'set_transition') run('set_transition', only!.input as CommandInput<'set_transition'>);
  else runEdits(next ? 'Transitions' : 'Remove transitions', edits);
  if (cuts.length !== 1) return;
  const [cut] = cuts as [Cut];
  setFocus(next ? { type: 'transition', clipId: cut.clipId, where: cut.where } : null);
  // The middle of the change is what the picture shows best.
  if (next) seek(cut.where === 'start' ? cut.at : cut.at - 2);
}

const DRAWN: ReadonlySet<Clip['kind']> = new Set(['text', 'shape', 'card', 'adjustment']);
/** The clip that is cut at the playhead: a selected one, else the footage on top. Titles over it only when there is nothing else. */
export function clipToSplit(frame: number): Clip | null {
  const { selection } = useProjectStore.getState();
  const here = picturesOf(getSequence()).toReversed().flatMap((t) => t.clips).filter((c) => frame > c.start && frame < clipEnd(c));
  return here.find((c) => selection.includes(c.id)) ?? here.find((c) => !DRAWN.has(c.kind)) ?? here[0] ?? null;
}

function putAtPlayhead(type: string): void {
  const at = currentFrame();
  // A cut is there already.
  const here = picturesOf(getSequence()).toReversed().flatMap(cutsOf).find((cut) => Math.abs(cut.at - at) <= 1);
  if (here) {
    put([here], type);
    return;
  }
  const clip = clipToSplit(at);
  if (!clip) {
    toast('There is no clip under the playhead to cut.', { detail: 'Move the playhead onto a picture first.' });
    return;
  }
  let made = '';
  const done = runTogether(`${transitionDef(type)!.name} at the playhead`, (options) => {
    const { fps } = getSequence();
    const { newClipIds } = run('split_clip', { at: framesToSeconds(at, fps), clipIds: [clip.id] }, options).output;
    // Linked sound is cut along with the picture; the transition belongs to the picture.
    made = newClipIds.find((id) => picturesOf(getSequence()).some((t) => t.clips.some((c) => c.id === id)))!;
    run('set_transition', { clipIds: [made], type: type as 'dissolve' }, options);
  });
  if (!done) return;
  setCuts({ scope: 'cut' });
  setFocus({ type: 'transition', clipId: made, where: 'start' });
}

/** What a click on a card does. Null stands for a plain cut. */
export function choose(scope: Scope, cuts: Cut[], type: string | null): void {
  if (scope === 'playhead') {
    if (type) putAtPlayhead(type);
  } else if (cuts.length) put(cuts, type);
  else toast('There is no cut to put this on yet.', { detail: `Split a clip${withKeys('edit.split')}, or drag this onto the start or the end of a clip.` });
}

export const allTransitions = (): Cut[] => picturesOf(getSequence()).flatMap((track) => track.clips.flatMap((_, i) => [edgeOf(track, i, 'start'), edgeOf(track, i, 'end')])).filter((cut, i, all) => transitionOf(cut) && all.findIndex((other) => sameCut(cut, other)) === i);

export function removeAll(): void {
  const cuts = allTransitions();
  const edits = (['start', 'end'] as const).flatMap((where): Edit[] => {
    const clipIds = cuts.filter((c) => c.where === where).map((c) => c.clipId);
    return clipIds.length ? [{ name: 'set_transition', input: { clipIds, where, type: null } }] : [];
  });
  if (edits.length) runEdits('Remove all transitions', edits);
  setFocus(null);
}

/** Plays the moment around a cut. */
export function playCut(cut: Cut, seconds = 0.8): void {
  const rate = exactFps(getSequence().fps);
  const around = (transitionOf(cut)?.duration ?? 0) / 2 + rate * seconds;
  getPlayer()?.play({ from: Math.max(0, Math.round(cut.at - around)), to: Math.round(cut.at + (joined(cut) || cut.where === 'start' ? around : 0)) });
}

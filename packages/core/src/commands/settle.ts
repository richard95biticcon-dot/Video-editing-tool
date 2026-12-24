/** What follows an edit of the main track: it closes up or waits for the voice, everything over it goes along, and the music ends with it. */
import { closeUp, goAlong, mainTrack, sameTiming } from '../closed';
import { shiftOf } from '../inStep';
import { pairUp, straighten } from '../pairs';
import { audibleClips, isWordless, speechInSource } from '../transcripts';
import { allClips, clipEnd, insertClip, isFree, trimTail } from '../timeline';
import type { Asset, Clip, Sequence, Track } from '../types';
import { clone } from '../util';
import { waitForVoice, type Waited } from '../waiting';
import { laneLike } from './cameraClips';
import type { CommandContext } from './define';
import { endMusicAt, lastUnder, storyEnd } from './ending';
import { wentWith } from './onWords';

function tell(ctx: CommandContext, { filled, empty }: Waited): void {
  const names = [...new Set(filled.map((c) => `"${c.name}"`))].slice(0, 2).join(' and ');
  if (empty > 1) ctx.note(`A voice speaks for ${ctx.seconds(empty)}s longer than there is picture. Make a shot beside it longer, or shorten the voice.`);
  else if (filled.length) ctx.note(`${names} ${filled.length > 1 ? 'are' : 'is'} seen longer, because the voice is still speaking there.`);
}

/** Where two sounds are to be heard at one time, one goes to another track: nobody moves their lips beside their words, and nothing is cut off. */
const toOtherTrack = (ctx: CommandContext, seq: Sequence) => (sound: Clip, at: number, home: Track): void => {
  const clip = { ...clone(sound), start: at };
  insertClip(laneLike(ctx, seq, home, (track) => isFree(track, at, clipEnd(clip))), clip);
};

/** `cut` are the places of sounds that were cut with their pictures, and `seen` the shots that sounds got for themselves. */
function takeAlong(ctx: CommandContext, seq: Sequence, before: Sequence, main: Track, cut: ReadonlyMap<string, number>, seen: ReadonlyMap<string, string>): void {
  const { assets } = ctx.project;
  const canEdit = (track: Track) => ctx.canEdit(track) && (!ctx.rows.size || ctx.rows.has(track.id));
  const heard = new Set(audibleClips(ctx.project, seq, [main.id]).map((a) => a.clip.id));
  // The sound of a shot can lie on a track of its own.
  const linked = new Set(seq.tracks.flatMap((t) => (t.kind === 'audio' && t.role !== 'music' ? t.clips.flatMap((c) => c.linkId ?? []) : [])));
  const speaks = (shot: Clip) => heard.has(shot.id) || (shot.kind === 'video' && linked.has(shot.linkId ?? ''));
  const hasWords = (asset: Asset) => !isWordless(asset, ctx.transcripts) && speechInSource(asset, ctx.transcripts)?.length !== 0;
  const talks = (shot: Clip) => shot.kind === 'sequence' || (speaks(shot) && hasWords(assets[shot.assetId!]!));
  const placed = seq.tracks.some((t) => t.role === 'voice' && t.clips.some((c) => ctx.places.has(c.id) || cut.has(c.id)));
  const waited = placed ? null : waitForVoice(seq, before, { assets, canEdit, talks, exchanged: ctx.exchanged });
  const beside = new Map([...seen].map(([sound, shot]) => [sound, main.clips.find((c) => c.id === shot)!.start]));
  const gone = goAlong(seq, before, canEdit, { assets, places: new Map([...(waited?.places ?? []), ...cut, ...beside, ...ctx.places]), gaps: !seq.closedUp, exchanged: ctx.exchanged, crowded: toOtherTrack(ctx, seq) });
  if (gone.length) ctx.note(wentWith(gone.map((c) => c.name)));
  if (waited) tell(ctx, waited);
}

/** Sounds that have a place already keep it beside their shots, which have gone somewhere else since. */
function stayWith(seq: Sequence, main: Track, was: readonly Clip[], places: Map<string, number>): void {
  for (const { clip } of allClips(seq)) {
    const [at, shot] = [places.get(clip.id), clip.linkId ? was.find((c) => c.linkId === clip.linkId) : undefined];
    const now = shot && main.clips.find((c) => c.id === shot.id);
    if (at !== undefined && now) places.set(clip.id, at + (shiftOf(shot, now, seq.fps) ?? 0));
  }
}

/** A layer that lay over all of the picture, such as snow or a look, still does, however long that is now. */
function coverAll(ctx: CommandContext, seq: Sequence, before: Sequence, main: Track): void {
  const [was, end] = [mainTrack(before)?.clips ?? [], clipEnd(main.clips.at(-1)!)];
  if (!was.length) return;
  for (const track of seq.tracks) {
    const [last, old] = [track.clips.at(-1), before.tracks.find((t) => t.id === track.id)?.clips.at(-1)];
    if (last?.kind !== 'adjustment' || old?.id !== last.id || !ctx.canEdit(track) || end <= last.start) continue;
    if (old.start <= was[0]!.start && Math.abs(clipEnd(old) - clipEnd(was.at(-1)!)) <= 2) trimTail(last, end - clipEnd(last), seq.fps);
  }
}

export function settleMain(ctx: CommandContext, seq: Sequence, before: Sequence | undefined): void {
  const main = mainTrack(seq);
  if (main && seq.closedUp && ctx.canEdit(main)) closeUp(seq);
  const cut = before && !ctx.copied.has(seq.id) ? pairUp(seq, before, (track) => ctx.canEdit(track), ctx.clipId) : new Map<string, number>();
  if (!main || !before || ctx.copied.has(seq.id)) return;
  if (sameTiming(main.clips, mainTrack(before)?.clips ?? [])) {
    if (ctx.along.has(seq.id)) goAlong(seq, before, (track) => ctx.canEdit(track), { assets: ctx.project.assets, places: ctx.places, pictures: true, crowded: toOtherTrack(ctx, seq) });
    return;
  }
  if (seq.closedUp || ctx.along.has(seq.id)) {
    const shots = cut.size ? main.clips.map((c) => ({ ...c })) : [];
    const seen = ctx.canEdit(main) ? straighten(seq, before, { assets: ctx.project.assets, newId: ctx.clipId, canEdit: (track) => ctx.canEdit(track) }) : null;
    if (seen) stayWith(seq, main, shots, cut);
    takeAlong(ctx, seq, before, main, cut, seen ?? new Map());
  }

  if (main.clips.length) coverAll(ctx, seq, before, main);

  // Music and backgrounds that ended with the picture still do, however long that is now. Captions only find their places later.
  const [was, end] = [before, seq].map(({ tracks }) => storyEnd({ tracks: tracks.filter((t) => t.role !== 'captions') })) as [number, number];
  if (was === end || !main.clips.length) return;
  for (const track of seq.tracks) {
    const [last, old] = [lastUnder(track), before.tracks.find((t) => t.id === track.id)?.clips.at(-1)];
    if (last && old?.id === last.id && ctx.canEdit(track) && Math.abs(clipEnd(old) - was) <= 2) endMusicAt(ctx, track, end);
  }
}

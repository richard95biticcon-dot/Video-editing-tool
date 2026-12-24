/** What follows an edit of the main track: it closes up or waits for the voice, everything over it goes along, and the music ends with it. */
import { closeUp, goAlong, mainTrack, sameTiming } from '../closed';
import { pairUp, straighten } from '../pairs';
import { audibleClips, isWordless, speechInSource } from '../transcripts';
import { clipEnd, trimTail } from '../timeline';
import type { Asset, Clip, Sequence, Track } from '../types';
import { waitForVoice, type Waited } from '../waiting';
import type { CommandContext } from './define';
import { endMusicAt, storyEnd } from './ending';
import { wentWith } from './onWords';

function tell(ctx: CommandContext, { filled, empty }: Waited): void {
  const names = [...new Set(filled.map((c) => `"${c.name}"`))].slice(0, 2).join(' and ');
  if (empty > 1) ctx.note(`A voice speaks for ${ctx.seconds(empty)}s longer than there is picture. Make a shot beside it longer, or shorten the voice.`);
  else if (filled.length) ctx.note(`${names} ${filled.length > 1 ? 'are' : 'is'} seen longer, because the voice is still speaking there.`);
}

function takeAlong(ctx: CommandContext, seq: Sequence, before: Sequence, main: Track, cut: ReadonlyMap<string, number>): void {
  const { assets } = ctx.project;
  const canEdit = (track: Track) => ctx.canEdit(track) && (!ctx.rows.size || ctx.rows.has(track.id));
  const heard = new Set(audibleClips(ctx.project, seq, [main.id]).map((a) => a.clip.id));
  // The sound of a shot can lie on a track of its own.
  const beside = new Set(seq.tracks.flatMap((t) => (t.kind === 'audio' && t.role !== 'music' ? t.clips.flatMap((c) => c.linkId ?? []) : [])));
  const speaks = (shot: Clip) => heard.has(shot.id) || (shot.kind === 'video' && beside.has(shot.linkId ?? ''));
  const hasWords = (asset: Asset) => !isWordless(asset, ctx.transcripts) && speechInSource(asset, ctx.transcripts)?.length !== 0;
  const talks = (shot: Clip) => shot.kind === 'sequence' || (speaks(shot) && hasWords(assets[shot.assetId!]!));
  const placed = seq.tracks.some((t) => t.role === 'voice' && t.clips.some((c) => ctx.places.has(c.id) || cut.has(c.id)));
  const waited = placed ? null : waitForVoice(seq, before, { assets, canEdit, talks, exchanged: ctx.exchanged });
  const gone = goAlong(seq, before, canEdit, { assets, places: new Map([...(waited?.places ?? []), ...cut, ...ctx.places]), gaps: !seq.closedUp, exchanged: ctx.exchanged });
  if (gone.length) ctx.note(wentWith(gone.map((c) => c.name)));
  if (waited) tell(ctx, waited);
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
  if (!main || !before || ctx.copied.has(seq.id) || sameTiming(main.clips, mainTrack(before)?.clips ?? [])) return;
  if (seq.closedUp || ctx.along.has(seq.id)) {
    if (ctx.canEdit(main)) straighten(seq, before, ctx.project.assets, ctx.clipId);
    takeAlong(ctx, seq, before, main, cut);
  }

  if (main.clips.length) coverAll(ctx, seq, before, main);

  // Music that ended with the picture still does, however long that is now. Captions only find their places later.
  const [was, end] = [before, seq].map(({ tracks }) => storyEnd({ tracks: tracks.filter((t) => t.role !== 'captions') })) as [number, number];
  if (was === end || !main.clips.length) return;
  for (const track of seq.tracks) {
    const [last, old] = [track.clips.at(-1), before.tracks.find((t) => t.id === track.id)?.clips.at(-1)];
    if (track.role === 'music' && last && old?.id === last.id && ctx.canEdit(track) && Math.abs(clipEnd(old) - was) <= 2) endMusicAt(ctx, track, end);
  }
}

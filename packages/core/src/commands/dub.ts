/** A copy of a timeline in another language, and single lines of it said again. */
import { z } from 'zod';
import { volumeOf } from '../balance';
import { hasResults } from '../built';
import { busesOf, busOf } from '../buses';
import { retimeWords, withoutSpaces } from '../captions';
import { makeClip } from '../defaults';
import { languageName, linesToDub, paceFor, spokenLines } from '../dub';
import { putAgain } from '../putByHand';
import { spokenPart } from '../repair';
import { exactFps } from '../time';
import { clipEnd, insertClip, isFree, removeClip } from '../timeline';
import { timelineWords } from '../transcripts';
import type { Asset, Clip, Sequence, SpokenLine, Track, TranscriptWord } from '../types';
import { freeName } from '../versions';
import { command, CommandError, invoke, type CommandContext } from './define';
import { captionTrack, layCaptions, styleCaptions } from './graphics';
import { rewriteScene } from './readyScenes';
import { recaption, recordedWith } from './repair';
import { holdSeats, makeWay } from './stage';
import { addCopy, copySequence, takePlace } from './structure';
import { assertOpen } from './versions';
import { wordCommands } from './words';

/** How many decibels a voice goes down by when it is only to be heard under the one that speaks for it, as with an interpreter in the news. */
const UNDER = 18;

const setSpeaker = wordCommands.find((c) => c.name === 'set_speaker')!;

const held = (volume: number): number => Math.round(Math.min(12, Math.max(-60, volume)) * 10) / 10;

/**
 * Gives a clip the recording of its line, from the first sound to the last, as fast as it has to be to end in time. That is the last whole frame of its
 * room. Returns whether it is late all the same.
 */
function speak(ctx: CommandContext, clip: Clip, asset: Asset, line: SpokenLine, room: number): boolean {
  if (!asset.hasAudio) throw new CommandError(`"${asset.name}" has no sound.`, 'Give the file in which the line is spoken.');
  const rate = exactFps(ctx.fps);
  const part = spokenPart(asset, ctx.transcripts[asset.id]?.words);
  const seconds = part.end - part.start;
  const frames = Math.max(1, Math.floor(room * rate + 1e-6));
  const speed = paceFor(seconds, frames / rate);
  const duration = Math.max(1, Math.ceil((seconds / speed) * rate - 1e-6));
  Object.assign(clip, { assetId: asset.id, name: line.text.replace(/\s+/g, ' ').slice(0, 60), sourceIn: part.start, speed, duration, line });
  if (line.speaker) invoke(ctx, setSpeaker as never, { words: [{ assetId: asset.id }], name: line.speaker } as never);
  return duration > frames;
}

/** Puts a line on the first of these tracks where nobody else speaks at that moment. When two people talk at once, that takes a second track. */
function seat(ctx: CommandContext, clip: Clip, tracks: Track[], name: string): void {
  const free = tracks.find((track) => isFree(track, clip.start, clipEnd(clip)));
  const home = free ?? ctx.newTrack('audio', { role: 'voice', name });
  if (!free) {
    const { tracks: all } = ctx.seq;
    all.splice(tracks.length ? all.indexOf(tracks.at(-1)!) + 1 : all.filter((t) => t.kind === 'video').length, 0, home);
    tracks.push(home);
  }
  insertClip(home, clip);
}

/** Takes away the footage in which a mouth says what a voice said until now, because it is wrong with other words. Returns the pictures under it. */
function forgetMouths(ctx: CommandContext, voice: Asset, jobIds: readonly string[], from: number, to: number): string[] {
  const { project, seq } = ctx;
  const says = ({ assetId, pendingJobId }: Clip): boolean => {
    const { ai } = project.assets[assetId ?? ''] ?? {};
    return assetId ? ai?.capability === 'lipsync' && Boolean(ai.sourceAssetIds?.includes(voice.id)) : jobIds.includes(pendingJobId ?? '');
  };
  return seq.tracks.flatMap((track, row) => (ctx.canEdit(track) ? track.clips.filter((c) => c.start < to && clipEnd(c) > from && says(c)) : []).flatMap((mouth) => {
    removeClip(track, mouth.id);
    const under = seq.tracks.slice(0, row).reverse().flatMap((t) => t.clips).find((c) => c.kind === 'video' && c.start <= mouth.start && clipEnd(c) > mouth.start);
    return under ? [under.id] : [];
  }));
}

/** The text of a line as words spread over the time in which the original is said. */
const spread = (text: string, start: number, end: number): TranscriptWord[] => retimeWords([{ text: '', start, end }], text.split(/\s+/).flatMap(withoutSpaces).join(' '));

/** The translation whose place a new one takes. It has to be one of the same video into the same language, and nobody may have paid to show it. */
function olderOne(ctx: CommandContext, source: Sequence, language: string, id: string): Sequence {
  const old = ctx.sequence(id);
  if (old.madeFrom !== source.id || old.language !== language) throw new CommandError(`"${old.name}" is not "${source.name}" in ${languageName(language) || language}.`, 'Make the new one beside it.');
  if (hasResults(ctx.project, id)) throw new CommandError(`"${old.name}" has results, so it stays the film that people saw.`, 'Make the new one beside it.');
  assertOpen(ctx, old, 0);
  return old;
}

const line = z.object({
  at: z.number().min(0), until: z.number().min(0), latest: z.number().min(0).describe('When it has to be over.'),
  original: z.string(), text: z.string(), speaker: z.string().max(120).optional(),
  assetId: z.string().optional().describe('The file in which it is spoken. Without one nobody says it.'),
  clipIds: z.array(z.string()).describe('The clips that say the original.'),
});

export const dubCommands = [
  command({
    name: 'dub_sequence', title: 'Another language', group: 'sequence',
    // The copilot has translate_timeline, which translates and has the lines spoken first.
    ai: false,
    description: 'Copies a timeline into another language: other voices say the lines, each where the original began and a little faster when it would not end in time, with new captions and titles. Pictures, music and effects stay as they are, and so does the original timeline.',
    input: z.object({
      sequenceId: z.string().optional().describe('Left out: the open one.'),
      language: z.string().min(2).max(35), name: z.string().min(1).max(200).optional(),
      lines: z.array(line).max(5000),
      written: z.array(z.object({ text: z.string(), places: z.array(z.object({ clipId: z.string(), field: z.string().optional() })) })).max(2000).default([]).describe('New words for titles and cards.'),
      old: z.enum(['gone', 'quiet', 'stays']).default('gone').describe('What becomes of the old voices. "stays" is for new captions only.'),
      captions: z.boolean().default(true),
      insteadOf: z.string().optional().describe('An older translation of it into this language, whose place the new one takes. Its name, its texts for the post, its cover and the notes on it stay.'),
    }),
    run(ctx, input) {
      const { project, transcripts } = ctx;
      const source = ctx.sequence(input.sequenceId);
      const old = input.insteadOf === undefined ? null : olderOne(ctx, source, input.language, input.insteadOf);
      if (!input.lines.length && !input.written.length) throw new CommandError('Nothing is translated yet.', 'Give the lines that are said, or what is written, in the other language.');
      const deaf = source.tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'sequence' && c.enabled && !c.audio.muted && project.sequences[c.sequenceId ?? ''] && linesToDub(project, project.sequences[c.sequenceId!]!, transcripts).length);
      const copy = copySequence(source, ctx.newId, ctx.now);
      const twins = new Map(source.tracks.flatMap((track, t) => track.clips.map((clip, c) => [clip.id, copy.tracks[t]!.clips[c]!] as const)));
      const twin = (id: string): Clip => {
        const clip = twins.get(id);
        if (!clip) throw new CommandError('The timeline has changed since it was translated.', 'Do it again, so that every line finds its place.');
        return clip;
      };
      copy.name = freeName(project, input.name ?? `${source.name} (${languageName(input.language) || input.language})`);
      copy.language = input.language;
      addCopy(ctx, source, copy);
      project.activeSequenceId = copy.id;

      // How loud each person was, so that the mix stays as it is. The new voices play into the group for voices, which may be set to another level.
      const loud = new Map<string | undefined, number[]>();
      const groupOf = (track: Track) => busOf(copy, track, project.assets).volume - busesOf(copy)[0]!.volume;
      const trackOf = new Map(copy.tracks.flatMap((track) => track.clips.map((clip) => [clip.id, track])));
      for (const { clipIds, speaker } of input.lines) for (const clip of clipIds.map(twin)) {
        const { loudness } = project.assets[clip.assetId ?? ''] ?? {};
        const track = trackOf.get(clip.id)!;
        if (loudness !== undefined) loud.set(speaker, [...(loud.get(speaker) ?? []), loudness + volumeOf(clip) + track.volume + groupOf(track)]);
      }
      if (input.old !== 'stays') for (const clip of new Set(input.lines.flatMap((l) => l.clipIds.map(twin)))) {
        delete clip.line;
        if (input.old === 'gone') clip.audio.muted = true;
        else {
          clip.audio.volume = clip.audio.under = held(clip.audio.volume - UNDER);
          for (const key of clip.keyframes['audio.volume'] ?? []) key.v = held(key.v - UNDER);
        }
      }

      const tracks: Track[] = [];
      /** Each line with the clip that says it, if there is one. */
      const spoken = input.lines.map((l) => {
        if (!l.assetId) return { l, voice: null, late: false, pictureIds: [] };
        const asset = ctx.asset(l.assetId);
        const start = ctx.frames(l.at);
        const voice = makeClip('audio', { id: ctx.clipId(), start, duration: 1, origin: ctx.actor });
        const late = speak(ctx, voice, asset, { original: l.original, text: l.text, seconds: l.until - l.at, ...(l.speaker ? { speaker: l.speaker } : {}) }, l.latest - ctx.seconds(start));
        const before = loud.get(l.speaker);
        if (before && asset.loudness !== undefined) voice.audio.volume = held(before.reduce((a, b) => a + b, 0) / before.length - asset.loudness);
        const pictures = recordedWith(ctx, l.clipIds.map((id) => twin(id).id), start, clipEnd(voice)).filter(({ clip }) => clip.kind === 'video');
        seat(ctx, voice, tracks, languageName(input.language) || 'Voice');
        return { l, voice, late, pictureIds: pictures.map(({ clip }) => clip.id) };
      });

      // A button with longer words needs more room, on a card that is new and so has no older self to compare it with.
      const { settle } = holdSeats(project, copy);
      for (const { text, places } of input.written) for (const { clipId, field } of places) {
        const clip = twin(clipId);
        if (clip.sequenceId) rewriteScene(ctx, clip, (old, key) => (key === field ? text : old));
        else if (clip.card && field) clip.card.fields[field] = text;
        else if (clip.text) Object.assign(clip, { name: text.replace(/\*/g, '').replace(/\s+/g, ' ').slice(0, 60) }).text!.text = text;
      }

      // The old ones are in the wrong language, also where a lock protected them on the original.
      for (const track of copy.tracks) if (track.role === 'captions') Object.assign(track, { clips: [], locked: false, aiLocked: false });
      const heard = input.captions && input.old !== 'stays' ? timelineWords(project, copy, transcripts) : [];
      const timed = new Set(heard.map((w) => w.clipId));
      // Where nobody can tell when each word is said, they are spread over their line.
      const guessed = spoken.filter(({ voice }) => !voice || !timed.has(voice.id)).flatMap(({ l, voice }) =>
        spread(l.text, voice ? ctx.seconds(voice.start) : l.at, voice ? ctx.seconds(clipEnd(voice)) : l.until).map((word) => ({ ...word, ...(l.speaker ? { speaker: l.speaker } : {}) })));
      const words = [...heard, ...guessed].sort((a, b) => a.start - b.start);
      if (input.captions && words.length) {
        const track = captionTrack(ctx);
        layCaptions(ctx, track, words, styleCaptions(ctx, track).maxWords);
      }
      settle();
      if (deaf.length && input.old !== 'stays') ctx.note(`What is said inside ${deaf.map((c) => `"${c.name}"`).join(' and ')} stays as it is. That is a timeline of its own: open it and translate it as well.`);
      const lines = spoken.flatMap(({ voice, late, pictureIds }) => (voice ? [{ clipId: voice.id, speed: Math.round(voice.speed * 1000) / 1000, late, start: ctx.seconds(voice.start), end: ctx.seconds(clipEnd(voice)), pictureIds }] : []));
      if (old) makeWay(project, copy, putAgain(project, old, copy, { fresh: copy.tracks.flatMap((t) => t.clips), theirs: { ...copy.put }, sameFrame: true }));
      const { id, name } = old ? takePlace(ctx, project.sequences[copy.id]!, old) : copy;
      project.activeSequenceId = id;
      return { sequenceId: id, name, lines };
    },
  }),

  command({
    name: 'say_line_again', title: 'Say a line again', group: 'edit',
    // The copilot has correct_translation, which has it spoken first.
    ai: false,
    description: 'Gives a line of a translated timeline other words: a new recording takes the place of the one before, fitted into the same time, and the captions follow. A mouth that was matched to the old words goes, and its picture is named.',
    input: z.object({
      clipId: z.string(), text: z.string().min(1), assetId: z.string().describe('The file in which the new words are spoken.'),
      jobIds: z.array(z.string()).default([]).describe('Jobs that are still making a mouth for the old words.'),
    }),
    run(ctx, { clipId, text, assetId, jobIds }) {
      const { clip, track } = ctx.clip(clipId);
      const now = spokenLines(ctx.seq).find((l) => l.clip.id === clipId);
      if (!now || !clip.assetId) throw new CommandError(`"${clip.name}" is not a line of a translated video.`, 'Choose one of the lines on the voice track.');
      const [old, asset] = [ctx.asset(clip.assetId), ctx.asset(assetId)];
      const gone = new Set(timelineWords(ctx.project, ctx.seq, ctx.transcripts).filter((w) => w.clipId === clipId).map((w) => `${w.assetId}:${w.index}`));
      const [from, to] = [clip.start, clipEnd(clip)];
      removeClip(track, clipId);
      const late = speak(ctx, clip, asset, { ...now.line, text }, now.room);
      if (old.loudness !== undefined && asset.loudness !== undefined) clip.audio.volume = held(clip.audio.volume + old.loudness - asset.loudness);
      seat(ctx, clip, [track], track.name);
      recaption(ctx, gone, clipId, [from, Math.max(to, clipEnd(clip))], 0);
      const pictureIds = forgetMouths(ctx, old, jobIds, from, to);
      // The next translation says these words as well, so this is no work that could be lost.
      if (ctx.seq.built) ctx.seq.built = { ...ctx.seq.built };
      return { ...ctx.describe(clipId), speed: Math.round(clip.speed * 1000) / 1000, late, pictureIds };
    },
  }),
];

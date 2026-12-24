/** Other takes of a shot: which files they are, which clips show one of them, where a clip goes on when another one takes its place, and which ones stay with it. */
import type { Capability } from './api';
import { UNSPACED } from './captions';
import { shiftOf } from './closed';
import type { Transcripts } from './commands/define';
import { takesOfLines } from './recorded';
import { allClips, clipEnd, sourceSpan, type ClipLocation } from './timeline';
import type { Asset, Clip, ClipTake, Sequence } from './types';

type Files = Readonly<Record<string, Asset>>;

/** Only what can be seen is put next to each other. */
export const isPictured = ({ kind }: Pick<Asset, 'kind'>): boolean => kind === 'image' || kind === 'video';
/** What can go on a timeline. A look, a font and a document cannot. */
export const isFootage = <T extends Pick<Asset, 'kind'>>(file: T): file is T & { kind: 'video' | 'audio' | 'image' } => isPictured(file) || file.kind === 'audio';
/** "pdf": what a file was when it came, whatever somebody calls it now. */
export const endingOf = ({ files }: Pick<Asset, 'files'>): string => /\.(\w+)$/.exec(files.original ?? '')?.[1] ?? '';

const HOLDS_FILE: ReadonlySet<Clip['kind']> = new Set(['video', 'image', 'audio', 'sequence', 'solid']);
/** Whether a clip shows or plays something that a file can stand in for. Words and drawn forms are not. */
export const isReplaceable = ({ kind }: Pick<Clip, 'kind'>): boolean => HOLDS_FILE.has(kind);

/** Whether a file can take the place of a sound, or else of a picture. What is heard in a video is a sound as well. */
export const canReplace = (file: Pick<Asset, 'kind' | 'hasAudio'>, sound: boolean): boolean => (sound ? file.kind === 'audio' || file.hasAudio : isPictured(file));

/** The sounds, the music and the scratch voice that come with the app follow rules. */
const BY_RULES = new Set<string>(['local/sound-effects', 'local/music', 'local/scratch-voice']);
/** Repairs of this computer clean up what was filmed. Nothing in them, or in what comes with the app, was thought up by a model. */
export const isMadeByAi = ({ ai }: { ai?: { capability: string; model?: string | undefined } | undefined }): boolean =>
  !!ai && ai.capability !== ('repair-video' satisfies Capability) && !BY_RULES.has(ai.model ?? '');

// ---------------------------------------------------------------------------------------------------------------------
// Which files are takes of the same shot

/** These show the same as before, only sharper, wider, cut out or with other lips. */
const SAME_PICTURE = new Set<string>(['remove-background', 'upscale-image', 'upscale-video', 'remove-video-background', 'repair-video', 'edit-video', 'outpaint-video', 'erase-from-video', 'lipsync'] satisfies Capability[]);
/** These begin with something that is there and change it. */
const CHANGES = new Set<string>([...SAME_PICTURE, 'edit-image' satisfies Capability]);
/** These also keep what happens at every moment of the part they were made from. */
const SAME_TIME = new Set<string>([...SAME_PICTURE, ...(['clean-voice', 'change-voice', 'split-sound'] satisfies Capability[])]);
/** And these change the picture alone. What is said stays known, and so does everything about it. */
export const KEEPS_SOUND: ReadonlySet<string> = new Set<string>(['upscale-video', 'remove-video-background', 'repair-video', 'outpaint-video', 'erase-from-video'] satisfies Capability[]);
/** These let a voice sound different, and it says the same words at the same time. */
const KEEPS_WORDS = new Set<string>(['clean-voice', 'change-voice'] satisfies Capability[]);
/** Whether the same words are said in a file as in what it was made from. Of a recording that was taken apart they are in the voice, if it has only one. */
export const saysTheSame = ({ ai, role, hasTranscript }: Asset): boolean =>
  KEEPS_SOUND.has(ai?.capability ?? '') || KEEPS_WORDS.has(ai?.capability ?? '') || (ai?.capability === ('split-sound' satisfies Capability) && role === 'voiceover' && Boolean(hasTranscript));
/** Two wishes that share this much of their words are for the same shot. */
const ALIKE = 0.6;

const sourceOf = (assets: Files, { ai }: Asset): Asset | undefined => ai?.sourceAssetIds?.flatMap((id) => assets[id] ?? []).find(isPictured);

/** What a version was made from, and the second of it at which it begins. The browser cuts out a part and keeps the rest of the file. */
export function stepBack({ ai }: Asset): { id: string; from: number } | null {
  const id = SAME_TIME.has(ai?.capability ?? '') && ai!.sourceAssetIds?.[0];
  const whole = ai?.provider === 'local' && ai.capability === 'remove-video-background';
  return id ? { id, from: whole ? 0 : (Number(ai!.params?.from) || 0) - (ai!.late ?? 0) } : null;
}

export interface Origin {
  /** The shot as it was made or filmed, before it was sharpened, cut out and so on. It can be gone from the library by now. */
  id: string;
  /** The oldest version of it that is still there. */
  shot: Asset;
  /** The second of the shot at which the file begins. */
  at: number;
}

export function originOf(assets: Files, asset: Asset): Origin {
  let origin: Origin = { id: asset.id, shot: asset, at: 0 };
  const seen = new Set<string>();
  for (let file: Asset | undefined = asset; file && !seen.has(file.id); file = assets[origin.id]) {
    seen.add(file.id);
    const step = stepBack(file);
    if (step) origin = { id: step.id, shot: assets[step.id] ?? file, at: origin.at + step.from };
  }
  return origin;
}

/** Leaves out what sounds like another one of these because it was made from it: less noise in the picture changes nothing that is said. */
export function heardOnce(assets: Files, files: readonly Asset[]): Asset[] {
  const here = new Set(files.map((f) => f.id));
  return files.filter((file) => {
    const seen = new Set<string>();
    for (let before: Asset | undefined = file; before && KEEPS_SOUND.has(before.ai?.capability ?? '') && !seen.has(before.id); ) {
      seen.add(before.id);
      before = assets[stepBack(before)?.id ?? ''];
      if (before && here.has(before.id)) return before.id === file.id;
    }
    return true;
  });
}

const wordsIn = (text: string): Set<string> => new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).flatMap((word) => (UNSPACED.test(word) ? [...word] : word)));

function shared(a: string, b: string): number {
  const [x, y] = [wordsIn(a), wordsIn(b)];
  const both = [...x].filter((word) => y.has(word)).length;
  return both / Math.max(1, x.size + y.size - both);
}

/** What is wanted comes first. After it stand light, style and what must not happen, which many shots have in common. */
const wish = (asset: Asset): string => asset.ai?.prompt?.trim().split(/(?<=[.!?。])\s+|\n/)[0] ?? '';
/** Several that are made at once are called "Kitchen, 1", "Kitchen, 2". */
const plainName = ({ name }: Asset): string => name.replace(/\.[^.\s]{2,5}$/, '').replace(/, \d+$/, '').toLowerCase();

function sameWish(a: Asset, b: Asset): boolean {
  if (!a.ai || !b.ai || a.kind !== b.kind || a.ai.capability !== b.ai.capability) return false;
  const from = ({ ai }: Asset): string => [...(ai!.sourceAssetIds ?? [])].sort().join(' ');
  if (from(a) !== from(b)) return false;
  return plainName(a) === plainName(b) || (wish(a) || wish(b) ? shared(wish(a), wish(b)) >= ALIKE : from(a) !== '');
}

/** 3: another take. 2: the same one, sharper or cut out. 1: what it was before it was changed, or what was made of it. 0: another shot. */
function closeness(assets: Files, a: Asset, b: Asset): number {
  const [first, second] = [originOf(assets, a), originOf(assets, b)];
  if (first.id === second.id) return 2;
  const [x, y] = [first.shot, second.shot];
  if ((x.filmedFor && x.filmedFor === y.filmedFor) || sameWish(x, y)) return 3;
  const madeFrom = (made: Asset, before: Asset): boolean => CHANGES.has(made.ai?.capability ?? '') && sourceOf(assets, made)?.id === before.id;
  return madeFrom(x, y) || madeFrom(y, x) ? 1 : 0;
}

/** The other takes of what a file shows: those that come closest first, and of these the newest. */
export function alternatesOf(assets: Files, asset: Asset): Asset[] {
  if (!isPictured(asset)) return [];
  return Object.values(assets)
    .filter((a) => a.id !== asset.id && isPictured(a) && a.status === 'ready')
    .map((other) => ({ other, close: closeness(assets, asset, other) }))
    .filter(({ close }) => close > 0)
    .sort((a, b) => b.close - a.close || b.other.createdAt - a.other.createdAt)
    .map(({ other }) => other);
}

// ---------------------------------------------------------------------------------------------------------------------
// Where one of them goes

/** The clips that show one of these files, from the start of the timeline on. What only stands in front of a title belongs to the clip below it. */
export function clipsShowing(seq: Sequence, assetIds: ReadonlySet<string>): Clip[] {
  return allClips(seq).flatMap(({ clip }) => (clip.kind !== 'audio' && !clip.front && clip.assetId && assetIds.has(clip.assetId) ? [clip] : [])).sort((a, b) => a.start - b.start);
}

/** Files whose lengths differ by less than this are equally long. */
const SAME_LENGTH = 0.12;
/** Enough words to find a line again. */
const LINE = 12;

/** Where the words that a clip begins with are said in another take, with as much time before them. */
function wordsAgain(clip: Clip, take: Asset, fps: number, transcripts: Transcripts): number | null {
  const end = clip.sourceIn + sourceSpan(clip, fps);
  const heard = (transcripts[clip.assetId!]?.words ?? []).filter((w) => w.start >= clip.sourceIn && w.end <= end).slice(0, LINE);
  const words = transcripts[take.id]?.words ?? [];
  if (!heard.length || !words.length) return null;
  const line = { id: 'line', text: heard.map((w) => w.text).join(' ') };
  const found = takesOfLines([line], [{ assetId: take.id, words: words.map((word, index) => ({ ...word, index })) }]).get('line')?.[0];
  const first = found && words.find((w) => w.start >= found.start);
  return first ? Math.max(0, first.start - (heard[0]!.start - clip.sourceIn)) : null;
}

/**
 * The second of another take that shows what a clip begins with now. What a clip keeps with it is known, and so is where versions of one file
 * begin, even if they were made from different parts of it. Then this can lie before the beginning. Two others that are equally long show the
 * same at the same moment. If they are not, the same words count, and without any the beginning of the file.
 */
export function lineUp(clip: Clip, take: Asset, assets: Files, fps: number, transcripts: Transcripts = {}): number {
  const before = assets[clip.assetId ?? ''];
  if (!before || !take.duration) return 0;
  const [now, next] = [before, take].map(({ id }) => clip.takes?.find((t) => t.assetId === id));
  if (now && next) return next.at + clip.sourceIn - now.at;
  const [was, is] = [originOf(assets, before), originOf(assets, take)];
  if (was.id === is.id) return clip.sourceIn + was.at - is.at;
  if (before.duration > 0 && Math.abs(take.duration - before.duration) < SAME_LENGTH) return clip.sourceIn;
  return clip.reversed ? 0 : (wordsAgain(clip, take, fps, transcripts) ?? 0);
}

/** The second of another take at which a clip begins that shows it instead of what it shows now. */
export const goesOnAt = (clip: Clip, take: Asset, assets: Files, fps: number, transcripts?: Transcripts): number => Math.max(0, lineUp(clip, take, assets, fps, transcripts));

const recordingOf = (assets: Files, { assetId }: Clip): string | undefined => (assets[assetId ?? ''] ? originOf(assets, assets[assetId!]!).id : undefined);

/** Frames by which a sound is out of step with a picture of the same recording. */
const apartBy = (seq: Sequence, shot: Clip, sound: Clip): number => Math.abs(shiftOf(shot, { ...sound, assetId: shot.assetId! }, seq.fps) ?? Infinity);

/** What is heard of a recording beside its picture: the sound that was taken off it, a version of that, or its parts. They are linked to it. */
export function soundsOf(seq: Sequence, assets: Files, clip: Clip): ClipLocation[] {
  const origin = clip.linkId ? recordingOf(assets, clip) : undefined;
  if (!origin) return [];
  const linked = allClips(seq).filter(({ clip: c }) => c.linkId === clip.linkId && recordingOf(assets, c) === origin);
  // Where two moments of one recording share the frame, a sound belongs to the one it is in step with.
  const others = linked.flatMap(({ clip: c }) => (c.kind === 'video' && c.id !== clip.id ? [c] : []));
  return linked.filter(({ clip: c }) => c.kind === 'audio' && c.id !== clip.id && others.every((other) => apartBy(seq, clip, c) <= apartBy(seq, other, c)));
}

/** The shot of which a sound was taken off. Of several that share the frame it is the one of the same recording, and of those the one it is in step with. */
export function shotOfSound(seq: Sequence, assets: Files, sound: Clip): Clip | undefined {
  if (sound.linkId === undefined) return undefined;
  const shots = seq.tracks.flatMap((t) => (t.kind === 'video' ? t.clips.filter((c) => c.linkId === sound.linkId && c.kind === 'video') : []));
  if (shots.length < 2) return shots[0];
  const own = shots.filter((c) => recordingOf(assets, c) === recordingOf(assets, sound));
  return own.length ? own.reduce((best, c) => (apartBy(seq, c, sound) < apartBy(seq, best, sound) ? c : best)) : shots[0];
}

/** Whether a shot is heard itself, and not through a clip of its sound beside it. */
export const soundWithin = (clip: Clip, assets: Files): boolean => clip.kind === 'video' && !clip.audio.muted && !!assets[clip.assetId ?? '']?.hasAudio;

/** How many frames the sound changes before the picture does where two shots meet. Below 0 it changes after it. */
export function soundLead(seq: Sequence, assets: Files, before: Clip | null, after: Clip | null): number {
  const [next] = after ? soundsOf(seq, assets, after).filter(({ clip }) => clip.start < clipEnd(after)).sort((a, b) => a.clip.start - b.clip.start) : [];
  if (after && next) return after.start - next.clip.start;
  const last = before && soundsOf(seq, assets, before).filter(({ clip }) => clipEnd(clip) > before.start).sort((a, b) => clipEnd(b.clip) - clipEnd(a.clip))[0];
  return before && last ? clipEnd(before) - clipEnd(last.clip) : 0;
}

// ---------------------------------------------------------------------------------------------------------------------
// Takes that stay with a clip

const shownBy = ({ assetId }: Pick<Clip, 'assetId'>) => (take: ClipTake): boolean => take.assetId === assetId;

/** With the one that is shown. It is missing where a clip got its media back from an older version of the video. */
const all = (clip: Pick<Clip, 'assetId' | 'takes' | 'sourceIn'>): ClipTake[] => {
  const { assetId, takes = [], sourceIn } = clip;
  return !assetId || takes.some(shownBy(clip)) ? takes : [...takes, { assetId, at: sourceIn }];
};

/** What a clip can be switched between, the one it shows among them. Empty when there is nothing to choose from. */
export function takesOf(clip: Pick<Clip, 'assetId' | 'takes' | 'sourceIn'>, assets: Files): ClipTake[] {
  const there = all(clip).filter((take) => take.assetId === clip.assetId || assets[take.assetId]?.status === 'ready');
  return there.length > (clip.assetId ? 1 : 0) ? there : [];
}

/** Gives a clip files to keep as its takes, each from where it shows what the clip shows now. */
export function joinTakes(clip: Clip, files: readonly Asset[], assets: Files, fps: number, transcripts?: Transcripts): void {
  const takes = [...all(clip)];
  const late = clip.sourceIn - (takes.find(shownBy(clip))?.at ?? 0);
  for (const file of files) if (!takes.some((take) => take.assetId === file.id)) takes.push({ assetId: file.id, at: lineUp(clip, file, assets, fps, transcripts) - late });
  if (takes.length > (clip.assetId ? 1 : 0)) clip.takes = takes;
}

/** For a place whose version could not be made: another one that was ordered with it, or else one that is still on its way. */
export function spareTake(clip: Clip, assets: Files, failedJob: string): Asset | undefined {
  const others = (clip.takes ?? []).flatMap(({ assetId }) => assets[assetId] ?? []).filter(({ ai }) => ai?.jobId !== failedJob);
  return others.find((a) => a.status === 'ready') ?? others.find((a) => a.status === 'processing' && a.ai?.jobId);
}

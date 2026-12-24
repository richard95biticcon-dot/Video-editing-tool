/**
 * What somebody has changed in a clip since the app cut it from a recording. Making the clip again begins with its moment and the style, so all of this
 * would be gone. It is noted after every edit (built.ts) and said before anything is lost (commands/renewClips.ts).
 */
import { bedOf } from './bed';
import { wornCaptions } from './captionSeat';
import { clipSource } from './faces';
import { headlineOf } from './headlines';
import { exactFps } from './time';
import { allClips } from './timeline';
import type { Clip, ClipCandidate, ClipWork, KeyframeMap, Project, Sequence } from './types';

/** Seconds. Less than a frame is the rounding of a cut and no change. */
const SLIP = 0.03;

/** The part of the recording that a clip is made from, as a text to compare. */
export const momentMark = ({ start, end, opening }: Pick<ClipCandidate, 'start' | 'end' | 'opening'>): string =>
  [...(opening ? [opening] : []), { start, end }].map((r) => `${r.start.toFixed(2)}-${r.end.toFixed(2)}`).join(' ');

/** The story of a clip: where the recording is shown and played. One from a finished cut has all the cameras and voices that were there. */
const storyIn = (seq: Sequence, assetId: string): Clip[] =>
  seq.tracks.filter((t) => t.role === 'main' || t.role === 'voice').flatMap((t) => t.clips.filter((c) => (seq.built?.clip?.cut ? !!c.assetId : c.assetId === assetId)));

/** The clips that show or play the recording: the story itself, and the second picture that is linked to it where two share the frame. */
export function recordingIn(seq: Sequence, assetId: string): Clip[] {
  const story = storyIn(seq, assetId);
  const links = new Set(story.flatMap((c) => c.linkId ?? []));
  return [...story, ...allClips(seq).flatMap(({ clip }) => (clip.assetId === assetId && links.has(clip.linkId ?? '') && !story.includes(clip) ? [clip] : []))];
}

/** What is played, one stretch after the other. Where a clip was only split it goes on, so that is one stretch. */
function stretchesOf(seq: Sequence, assetId: string): { start: number; end: number; how: string }[] {
  const out: { start: number; end: number; how: string }[] = [];
  for (const clip of storyIn(seq, assetId)) {
    const [{ start, end }, how, last] = [clipSource(clip, seq.fps), JSON.stringify([clip.enabled, clip.speed, clip.reversed, clip.ramp, clip.assetId]), out.at(-1)];
    if (last?.how === how && Math.abs(last.end - start) < SLIP) last.end = end;
    else out.push({ start, end, how });
  }
  return out;
}

const movesOf = (keyframes: KeyframeMap, which: RegExp, not: boolean, exact: boolean) =>
  Object.entries(keyframes).filter(([path]) => which.test(path) !== not).map(([path, keys]) => (exact ? [path, keys] : path));
const FRAMING = /^(transform|crop|backdrop)\b/;
const SOUND = /^audio\b/;

/** The values there are, whatever number of clips has them: both halves of a clip that was split have the same ones. */
const values = (all: unknown[]): string => JSON.stringify([...new Set(all.map((v) => JSON.stringify(v)))].sort());

/** What a clip is like in one respect, as a text to compare. `exact` includes how it moves, which is written in another way after a split. */
const TOLD: Record<Exclude<ClipWork, 'cuts' | 'words'>, (project: Project, seq: Sequence, clips: Clip[], exact: boolean) => string> = {
  framing: (_p, _s, clips, exact) => values(clips.map(({ fit, crop, transform, backdrop, keyframes, motionIn, motionOut, motionLoop }) => [
    fit, crop, transform, backdrop, movesOf(keyframes, FRAMING, false, exact), ...[motionIn, motionOut, motionLoop].map((m) => (m && !exact ? [m.id, m.strength] : m)),
  ])),
  colour: (_p, { background }, clips, exact) => values([background, ...clips.map(({
    id: _i, name: _n, start: _a, duration: _d, sourceIn: _o, linkId: _l, groupId: _g, origin: _w, note: _t, audio: _u, fit: _f, crop: _c, transform: _m, backdrop: _b, motionIn: _s, motionOut: _e, motionLoop: _r, keyframes, ...look
  }) => [look, movesOf(keyframes, new RegExp(`${FRAMING.source}|${SOUND.source}`), true, exact)])]),
  sound: (_p, { tracks, buses, loudness, masterVolume }, clips, exact) => values([
    [buses, loudness, masterVolume], ...tracks.filter((t) => t.clips.some((c) => clips.includes(c))).map((t) => [t.muted, t.volume, t.pan, t.duck, t.bus]), ...clips.map(({ audio: { balanced: _by, ...audio }, keyframes }) => [audio, movesOf(keyframes, SOUND, false, exact)]),
  ]),
  // Where it ends goes by the picture, and is nobody's work.
  music: (_p, seq) => {
    const bed = bedOf(seq);
    return JSON.stringify([bed.length > 0, values(bed.map(({ enabled, audio: { volume, muted }, keyframes }) => [enabled, volume, muted, keyframes])), values(seq.tracks.filter((t) => t.clips.some((c) => bed.includes(c))).map((t) => [t.muted, t.volume, t.duck]))]);
  },
  headline: (_p, seq) => {
    const clip = headlineOf(seq);
    if (!clip) return '';
    const { style, width, room } = clip.text!;
    const { x, y, ...transform } = clip.transform;
    // Longer words are set smaller, and one that the app has placed may move by itself.
    const put = clip.headlineAt !== undefined && Math.abs(clip.headlineAt - y) < 0.002;
    return JSON.stringify([{ ...style, size: room?.size ?? style.size }, width, x, put || y, transform, clip.motionIn, clip.motionOut, clip.motionLoop, clip.keyframes, clip.start, clip.duration]);
  },
  captions: (project, seq) => {
    const track = seq.tracks.find((t) => t.role === 'captions' && t.captionStyle && t.clips.length);
    return track ? JSON.stringify([wornCaptions(project, seq, track), track.captionStyle!.speakerColors, track.hidden, values(track.clips.map((c) => c.caption?.style))]) : '';
  },
};

/** The words of the captions, with how each of them is picked out and the second at which it is shown. */
const wordsIn = (seq: Sequence) => allClips(seq).flatMap(({ clip }) => (clip.caption?.words ?? []).map(({ text, emphasis, emoji, start }) => ({ text, mark: emphasis || emoji ? `${emphasis ?? false} ${emoji ?? ''}` : '', at: clip.start / exactFps(seq.fps) + start })));

/** Whether an edit left something in the captions that a clip made anew would not have. Another wording is remembered as a correction, so that one has it too. */
function recaptioned(before: Project, after: Project, old: Sequence, now: Sequence): boolean {
  const [was, is] = [wordsIn(old), wordsIn(now)];
  const [same, marks] = [was.length === is.length, (all: typeof was, placed: boolean) => JSON.stringify(placed ? all.map((w) => w.mark) : all.flatMap((w) => w.mark || []))];
  if (marks(was, same) !== marks(is, same)) return true;
  return before.fixes === after.fixes && (!same || was.some((w, i) => w.text !== is[i]!.text || Math.abs(w.at - is[i]!.at) > SLIP * 2));
}

/** Everything that an edit has changed in a clip, by kind. When it cut the recording, that explains the rest of it. */
export function workOn(before: Project, after: Project, sequenceId: string): ClipWork[] {
  const [old, now] = [before.sequences[sequenceId]!, after.sequences[sequenceId]!];
  const assetId = after.clip.candidates.find((c) => c.sequenceId === sequenceId)?.assetId;
  if (!assetId) return [];
  const [was, is] = [stretchesOf(old, assetId), stretchesOf(now, assetId)];
  if (was.length !== is.length || was.some((w, i) => w.how !== is[i]!.how || Math.abs(w.start - is[i]!.start) >= SLIP || Math.abs(w.end - is[i]!.end) >= SLIP)) return ['cuts'];
  const [had, has] = [recordingIn(old, assetId), recordingIn(now, assetId)];
  const exact = had.length === has.length;
  const told = (Object.keys(TOLD) as (keyof typeof TOLD)[]).filter((kind) => TOLD[kind](before, old, had, exact) !== TOLD[kind](after, now, has, exact));
  return recaptioned(before, after, old, now) ? [...told, 'words'] : told;
}

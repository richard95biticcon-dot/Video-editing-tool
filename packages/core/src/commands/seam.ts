/** Words on the line where two pictures meet: a headline ends there, captions begin there. When that line moves, they go along. */
import { captionPreset } from '../captions';
import { backToUsual, captionWish, putCaptions } from '../captionSeat';
import { clearPlace, takenBy } from '../clearPlace';
import type { Size } from '../layout';
import { refitPieces } from '../pieces';
import { areaFor, keepSafe } from '../safe';
import { captionsOf, lineAt, near, seams, under } from '../seams';
import { refitSplits } from '../splitScreen';
import { exactFps } from '../time';
import { clipEnd } from '../timeline';
import type { Clip, Project, Sequence } from '../types';
import type { CommandContext } from './define';
import { textHeight } from './graphics';

/** Seconds. A headline is not in another place for less than this. */
export const HOP = 0.7;
/** Further down than this a headline would stand where captions do, and rather lies on hair. */
const LOWEST = -0.1;

const tidy = (y: number): number => Math.round(y * 10000) / 10000;

/** Where a headline stands while one picture fills the frame and nothing is in its way. */
export const headlinePlace = (project: Project, seq: Sequence): number => keepSafe(-0.29, 0.1, areaFor(project, seq));

interface Stretch {
  from: number;
  to: number;
}

/** What is shown while a clip is there, one stretch after the other: two pictures that meet on a line, or one that fills the frame. */
function stretchesOf(project: Project, seq: Sequence, clip: Clip): (Stretch & { line: number | undefined })[] {
  const [lines, end] = [seams(project, seq, seq), clipEnd(clip)];
  const edges = [clip.start, ...lines.flatMap((l) => [l.start, l.end]).filter((at) => at > clip.start && at < end)].sort((a, b) => a - b);
  return edges.flatMap((from, i) => {
    const to = edges[i + 1] ?? end;
    return to > from ? [{ from, to, line: lines.find((l) => from >= l.start && from < l.end)?.line }] : [];
  });
}

/** The height for a headline where one picture fills the frame: as near to the usual one as faces, hair and other words let it. */
function freePlace(project: Project, seq: Sequence, clip: Clip): number {
  const [usual, taken] = [headlinePlace(project, seq), takenBy(project, seq, clip)];
  const [longest] = stretchesOf(project, seq, clip).filter(({ line }) => line === undefined).sort((a, b) => b.to - b.from - (a.to - a.from));
  if (!taken || !longest) return usual;
  const wish = keepSafe(usual, taken.height / seq.height, areaFor(project, seq));
  const y = clearPlace(project, seq, { ...taken, start: longest.from, duration: longest.to - longest.from }, wish, new Set([clip.id]));
  return y <= LOWEST ? y : wish;
}

/** Where a headline belongs, one place after the other: on the line between two pictures, clear of both faces and of the captions below it, and at its `usual` height while one picture fills the frame. */
function staysOf(project: Project, seq: Sequence, clip: Clip, usual: number): (Stretch & { y: number })[] {
  const [end, short] = [clipEnd(clip), HOP * exactFps(seq.fps)];
  const stays: (Stretch & { y: number })[] = [];
  for (const { from, to, line } of stretchesOf(project, seq, clip)) {
    const last = stays.at(-1);
    const y = line === undefined ? usual : tidy(line - textHeight(clip, seq) / 2);
    if (last && (last.y === y || (to - from < short && to < end))) last.to = to;
    else stays.push({ from, to, y });
  }
  if (stays.length > 1 && stays[0]!.to - stays[0]!.from < short) stays.shift();
  // Nobody reads on for the last few frames in another place: it leaves together with the picture.
  if (stays.length > 1 && end - stays.at(-1)!.from < short) stays.pop();
  return stays;
}

/** Puts a headline where it belongs for what is shown now. */
export function seatHeadline(project: Project, seq: Sequence, clip: Clip): void {
  clip.headlineAt = freePlace(project, seq, clip);
  const stays = staysOf(project, seq, clip, clip.headlineAt);
  clip.duration = stays.at(-1)!.to - clip.start;
  clip.transform.y = stays[0]!.y;
  if (stays.length > 1) clip.keyframes['transform.y'] = stays.map(({ from, y }, i) => ({ t: i ? from - clip.start : 0, v: y, ease: 'hold' }));
  else delete clip.keyframes['transform.y'];
}

/** Whether a headline stands where the app puts it, so that it may find it another place. Otherwise somebody moved it. */
export function standsAsPut(project: Project, seq: Sequence, clip: Clip): boolean {
  if (!clip.text || clip.beat !== 'hook' || clip.seat) return false;
  const keys = clip.keyframes['transform.y'];
  if (keys?.some((k) => k.ease !== 'hold')) return false;
  const heights = keys?.length ? keys.map((k) => k.v) : [clip.transform.y];
  const stays = staysOf(project, seq, clip, clip.headlineAt ?? headlinePlace(project, seq));
  return heights.length === stays.length && stays.every(({ y }, i) => near(y, heights[i]!));
}

/** Finds the headlines that stand where the app puts them. What comes back puts them there again, whatever is shown then. Any other was moved by somebody and stays. */
export function holdHeadlines(project: Project, seq: Sequence, canvas: Size = seq): { own: ReadonlySet<Clip>; settle: () => void } {
  const was = { ...seq, width: canvas.width, height: canvas.height };
  const own = new Set(seq.tracks.flatMap((t) => (t.kind === 'video' ? t.clips.filter((clip) => standsAsPut(project, was, clip)) : [])));
  const met = seams(project, seq, canvas).length > 0;
  return { own, settle: () => { for (const clip of own) if (clip.headlineAt !== undefined || met || seams(project, seq, seq).length) seatHeadline(project, seq, clip); } };
}

/** The titles that stand on the line between two pictures or right below it, by their ids. */
export function onLines(project: Project, seq: Sequence, canvas: Size = seq): Map<string, { clip: Clip; above: boolean }> {
  const lines = seams(project, seq, canvas);
  const titles = new Map<string, { clip: Clip; above: boolean }>();
  for (const clip of lines.length ? seq.tracks.flatMap((t) => (t.kind === 'video' ? t.clips : [])) : []) {
    if (!clip.text || clip.keyframes['transform.y']) continue;
    const at = lines.find((l) => l.start < clip.start + clip.duration && l.end > clip.start);
    const half = textHeight(clip, canvas) / 2;
    if (at && (near(clip.transform.y + half, at.line) || near(clip.transform.y - half, at.line))) titles.set(clip.id, { clip, above: clip.transform.y < at.line });
  }
  return titles;
}

/** Finds the words that stand on a line now. What comes back puts them on it again, wherever it is then. */
export function holdWords(project: Project, seq: Sequence, canvas: Size = seq): () => void {
  const lines = seams(project, seq, canvas);
  const track = captionsOf(seq);
  const style = track?.captionStyle;
  const headlines = holdHeadlines(project, seq, canvas);
  const titles = [...onLines(project, seq, canvas).values()].filter(({ clip }) => !headlines.own.has(clip));
  const below = style && lines[0] && near(style.y, under(lines[0].line, style, canvas)) ? track : null;
  const wish = below && captionWish(project, seq, below);
  const single = (track?.clips ?? []).filter((clip) => {
    const line = clip.caption?.style.y === undefined ? undefined : lineAt(lines, clip);
    return line !== undefined && near(clip.caption!.style.y!, under(line, { ...style!, ...clip.caption!.style }, canvas));
  });
  return () => {
    const now = seams(project, seq, seq);
    for (const clip of single) {
      const line = lineAt(now, clip);
      if (line === undefined) delete clip.caption!.style.y;
      else clip.caption!.style.y = under(line, { ...style!, ...clip.caption!.style }, seq);
    }
    for (const { clip, above } of titles) {
      const at = now.find((l) => l.start < clip.start + clip.duration && l.end > clip.start);
      if (at) clip.transform.y = tidy(at.line + (textHeight(clip, seq) / 2) * (above ? -1 : 1));
    }
    headlines.settle();
    // All captions of a track share one place, so it only moves when the line is the same everywhere, or gone.
    if (below && !now[0]) backToUsual(project, seq, below);
    else if (below && now.every((l) => near(l.line, now[0]!.line))) putCaptions(below, wish ?? captionPreset(style!.preset).y, under(now[0]!.line, style!, seq));
  };
}

/** Fits the parts of a frame that had another shape into this one. What comes back puts the words between them in place. */
export function refitParts(ctx: CommandContext, seq: Sequence, clips: readonly Clip[], was: Size): () => void {
  const settle = holdWords(ctx.project, seq, { width: was.width, height: was.height });
  const done = refitSplits(ctx.project, seq, clips, was);
  refitPieces(seq, clips.filter((c) => !done.has(c.id)), ctx.project.assets, was);
  return settle;
}

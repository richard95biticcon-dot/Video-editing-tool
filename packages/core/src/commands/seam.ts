/** Words on the line where two pictures meet: a headline ends there, captions begin there. When that line moves, they go along. */
import { captionPreset } from '../captions';
import { backToUsual, captionWish, putCaptions } from '../captionSeat';
import type { Size } from '../layout';
import { refitPieces } from '../pieces';
import { areaFor, keepSafe } from '../safe';
import { captionsOf, lineAt, near, seams, under } from '../seams';
import { exactFps } from '../time';
import { clipEnd } from '../timeline';
import type { Clip, Project, Sequence } from '../types';
import type { CommandContext } from './define';
import { textHeight } from './graphics';

/** Seconds. A headline is not in another place for less than this. */
const HOP = 0.7;

const tidy = (y: number): number => Math.round(y * 10000) / 10000;

/** Where a headline stands while one picture fills the frame. */
export const headlinePlace = (project: Project, seq: Sequence): number => keepSafe(-0.29, 0.1, areaFor(project, seq));

interface Stay {
  from: number;
  to: number;
  y: number;
}

/** Where a headline belongs, one place after the other: on the line between two pictures, clear of both faces and of the captions below it, and at its usual height while one picture fills the frame. */
function staysOf(project: Project, seq: Sequence, clip: Clip): Stay[] {
  const [lines, usual, end, short] = [seams(project, seq, seq), headlinePlace(project, seq), clipEnd(clip), HOP * exactFps(seq.fps)];
  const changes = [clip.start, ...lines.flatMap((l) => [l.start, l.end]).filter((at) => at > clip.start && at < end)].sort((a, b) => a - b);
  const stays: Stay[] = [];
  changes.forEach((from, i) => {
    const to = changes[i + 1] ?? end;
    const last = stays.at(-1);
    const on = lines.find((l) => from >= l.start && from < l.end);
    const y = on ? tidy(on.line - textHeight(clip, seq) / 2) : usual;
    if (last && (last.y === y || (to - from < short && to < end))) last.to = to;
    else if (to > from) stays.push({ from, to, y });
  });
  if (stays.length > 1 && stays[0]!.to - stays[0]!.from < short) stays.shift();
  // Nobody reads on for the last few frames in another place: it leaves together with the picture.
  if (stays.length > 1 && end - stays.at(-1)!.from < short) stays.pop();
  return stays;
}

/** Puts a headline where it belongs for what is shown now. */
export function seatHeadline(project: Project, seq: Sequence, clip: Clip): void {
  const stays = staysOf(project, seq, clip);
  clip.duration = stays.at(-1)!.to - clip.start;
  clip.transform.y = stays[0]!.y;
  if (stays.length > 1) clip.keyframes['transform.y'] = stays.map(({ from, y }, i) => ({ t: i ? from - clip.start : 0, v: y, ease: 'hold' }));
  else delete clip.keyframes['transform.y'];
}

/** Finds the headlines that stand where the app puts them. What comes back puts them there again, whatever is shown then. Any other was moved by somebody and stays. */
export function holdHeadlines(project: Project, seq: Sequence, canvas: Size = seq): { own: ReadonlySet<Clip>; settle: () => void } {
  const was = { ...seq, width: canvas.width, height: canvas.height };
  const own = new Set(seq.tracks.flatMap((t) => (t.kind === 'video' ? t.clips : [])).filter((clip) => {
    if (!clip.text || clip.beat !== 'hook' || clip.seat) return false;
    const keys = clip.keyframes['transform.y'];
    if (keys?.some((k) => k.ease !== 'hold')) return false;
    const heights = keys?.length ? keys.map((k) => k.v) : [clip.transform.y];
    const stays = staysOf(project, was, clip);
    return heights.length === stays.length && stays.every(({ y }, i) => near(y, heights[i]!));
  }));
  const met = seams(project, seq, canvas).length > 0;
  return { own, settle: () => { if (met || seams(project, seq, seq).length) for (const clip of own) seatHeadline(project, seq, clip); } };
}

/** Finds the words that stand on a line now. What comes back puts them on it again, wherever it is then. */
export function holdWords(project: Project, seq: Sequence, canvas: Size = seq): () => void {
  const lines = seams(project, seq, canvas);
  const track = captionsOf(seq);
  const style = track?.captionStyle;
  const headlines = holdHeadlines(project, seq, canvas);
  const titles: { clip: Clip; above: boolean }[] = [];
  for (const clip of seq.tracks.flatMap((t) => (t.kind === 'video' ? t.clips : []))) {
    if (!clip.text || clip.keyframes['transform.y'] || headlines.own.has(clip)) continue;
    const at = lines.find((l) => l.start < clip.start + clip.duration && l.end > clip.start);
    const half = textHeight(clip, canvas) / 2;
    if (at && (near(clip.transform.y + half, at.line) || near(clip.transform.y - half, at.line))) titles.push({ clip, above: clip.transform.y < at.line });
  }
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
  refitPieces(seq, clips, ctx.project.assets, was);
  return settle;
}

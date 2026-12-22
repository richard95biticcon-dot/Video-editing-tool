/** Words on the line where two pictures meet: a headline ends there, captions begin there. When that line moves, they go along. */
import type { Size } from '../layout';
import { refitPieces, seamOf } from '../pieces';
import { captionHeight } from '../safe';
import type { CaptionStyle, Clip, Project, Sequence } from '../types';
import type { CommandContext } from './define';
import { textHeight } from './graphics';

type Seams = Pick<Project, 'assets'>;

/** The lines on which two pictures meet, one above the other, with the frames from and to which they do. */
function seams({ assets }: Seams, seq: Sequence, canvas: Size): { start: number; end: number; line: number }[] {
  const main = seq.tracks.find((t) => t.role === 'main' && t.clips.length) ?? seq.tracks.find((t) => t.kind === 'video');
  return (main?.clips ?? []).flatMap((clip) => {
    const asset = assets[clip.assetId ?? ''];
    const line = asset?.width && asset.height ? seamOf(clip, asset, canvas) : null;
    return line === null ? [] : [{ start: clip.start, end: clip.start + clip.duration, line }];
  });
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.012;

/** Finds the words that stand on a line now. What comes back puts them on it again, wherever it is then. */
export function holdWords(project: Seams, seq: Sequence, canvas: Size = seq): () => void {
  const lines = seams(project, seq, canvas);
  const style = seq.tracks.find((t) => t.captionStyle && t.clips.some((c) => c.caption))?.captionStyle;
  const titles: { clip: Clip; above: boolean }[] = [];
  for (const clip of seq.tracks.flatMap((t) => (t.kind === 'video' ? t.clips : []))) {
    if (!clip.text || clip.keyframes['transform.y']) continue;
    const at = lines.find((l) => l.start < clip.start + clip.duration && l.end > clip.start);
    const half = textHeight(clip, canvas) / 2;
    if (at && (near(clip.transform.y + half, at.line) || near(clip.transform.y - half, at.line))) titles.push({ clip, above: clip.transform.y < at.line });
  }
  const below: CaptionStyle | null = style && lines[0] && near(style.y - captionHeight(style, { ...seq, ...canvas }) / 2, lines[0].line) ? style : null;
  return () => {
    const now = seams(project, seq, seq);
    for (const { clip, above } of titles) {
      const at = now.find((l) => l.start < clip.start + clip.duration && l.end > clip.start);
      if (at) clip.transform.y = Math.round((at.line + (textHeight(clip, seq) / 2) * (above ? -1 : 1)) * 10000) / 10000;
    }
    // All captions of a track share one place, so it only moves when the line is the same everywhere.
    if (below && now[0] && now.every((l) => near(l.line, now[0]!.line))) below.y = Math.round((now[0].line + captionHeight(below, seq) / 2) * 1000) / 1000;
  };
}

/** Fits the parts of a frame that had another shape into this one. What comes back puts the words between them in place. */
export function refitParts(ctx: CommandContext, seq: Sequence, clips: readonly Clip[], was: Size): () => void {
  const settle = holdWords(ctx.project, seq, { width: was.width, height: was.height });
  refitPieces(seq, clips, ctx.project.assets, was);
  return settle;
}

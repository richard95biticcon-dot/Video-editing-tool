/** Words on the line where two pictures meet: a headline ends there, captions begin there. When that line moves, they go along. */
import type { Size } from '../layout';
import { refitPieces } from '../pieces';
import { captionsOf, lineAt, near, seams, under, usualPlace } from '../seams';
import type { CaptionStyle, Clip, Project, Sequence } from '../types';
import type { CommandContext } from './define';
import { textHeight } from './graphics';

/** Finds the words that stand on a line now. What comes back puts them on it again, wherever it is then. */
export function holdWords(project: Project, seq: Sequence, canvas: Size = seq): () => void {
  const lines = seams(project, seq, canvas);
  const track = captionsOf(seq);
  const style = track?.captionStyle;
  const titles: { clip: Clip; above: boolean }[] = [];
  for (const clip of seq.tracks.flatMap((t) => (t.kind === 'video' ? t.clips : []))) {
    if (!clip.text || clip.keyframes['transform.y']) continue;
    const at = lines.find((l) => l.start < clip.start + clip.duration && l.end > clip.start);
    const half = textHeight(clip, canvas) / 2;
    if (at && (near(clip.transform.y + half, at.line) || near(clip.transform.y - half, at.line))) titles.push({ clip, above: clip.transform.y < at.line });
  }
  const below: CaptionStyle | null = style && lines[0] && near(style.y, under(lines[0].line, style, canvas)) ? style : null;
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
      if (at) clip.transform.y = Math.round((at.line + (textHeight(clip, seq) / 2) * (above ? -1 : 1)) * 10000) / 10000;
    }
    // All captions of a track share one place, so it only moves when the line is the same everywhere, or gone.
    if (below && !now[0]) below.y = usualPlace(project, seq, below);
    else if (below && now.every((l) => near(l.line, now[0]!.line))) below.y = under(now[0]!.line, below, seq);
  };
}

/** Fits the parts of a frame that had another shape into this one. What comes back puts the words between them in place. */
export function refitParts(ctx: CommandContext, seq: Sequence, clips: readonly Clip[], was: Size): () => void {
  const settle = holdWords(ctx.project, seq, { width: was.width, height: was.height });
  refitPieces(seq, clips, ctx.project.assets, was);
  return settle;
}

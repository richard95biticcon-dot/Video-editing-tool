/** What people look at while they listen: the picture and the sound wave of a clip without footage. */
import { changeCard } from '../cards';
import { fitSize, refScale } from '../layout';
import { captionHeight, safeArea, targetPlatforms } from '../safe';
import type { CaptionStyle, Clip, Project, Sequence } from '../types';
import { textHeight } from './graphics';

/** Reference pixels. A picture that would get smaller than `picture` goes behind everything instead of above the wave. */
const SPACE = { wave: 220, lowWave: 140, gap: 44, picture: 380 };
/** How far a picture is darkened when words stand on it, as an exposure. */
export const DIMMED = -1.5;

interface SoundParts {
  headline: Clip | null;
  /** The style of the captions, already where it belongs. */
  captions: CaptionStyle | null;
  /** A colour, a picture that fills the frame, or one that is shown whole. */
  back: Clip;
  wave: Clip | null;
}

/** Shares the room that the headline and the captions leave. */
export function placeSound(project: Project, seq: Sequence, { headline, captions, back, wave }: SoundParts): void {
  const area = safeArea(seq, targetPlatforms(project));
  const one = refScale(seq) / seq.height;
  const top = headline ? headline.transform.y + textHeight(headline, seq) / 2 : -0.5 + (area?.top ?? 0.05);
  const bottom = captions ? captions.y - captionHeight(captions, seq) / 2 : 0.5 - (area?.bottom ?? 0.05);
  const [middle, room] = [(top + bottom) / 2, Math.max(60, (bottom - top) / one - 2 * SPACE.gap)];
  let [y, tall] = [middle, Math.min(SPACE.wave, room)];

  const image = back.assetId ? project.assets[back.assetId] : undefined;
  if (image && back.fit === 'contain') {
    const below = wave ? SPACE.lowWave + SPACE.gap : 0;
    const full = fitSize('contain', image, seq);
    const scale = Math.min(1, (0.72 * seq.width) / full.width, ((room - below) * refScale(seq)) / full.height);
    const height = (full.height * scale) / refScale(seq);
    const above = height >= SPACE.picture;
    Object.assign(back.transform, above ? { scale: Math.round(scale * 1000) / 1000, y: middle - (below / 2) * one } : { scale: 1, y: 0 });
    back.color.exposure = above ? 0 : DIMMED;
    if (!image.hasAlpha) Object.assign(back, { radius: above ? 36 : 0, shadow: { enabled: above, color: '#00000066', blur: 60, x: 0, y: 24 } });
    if (above) [y, tall] = [middle + ((height + SPACE.gap) / 2) * one, SPACE.lowWave];
  }
  if (!wave) return;
  wave.transform.y = y;
  changeCard(wave, (card) => ({ ...card, fields: { ...card.fields, height: Math.round(tall) } }));
}

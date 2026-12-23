/** Takes something out of the open project, to put it on the shelf. The clips to look at are the selected ones, or the one under the playhead. */
import {
  CAPTION_PRESETS, captionPreset, clone, effectDef, effectsOf, isGraded, look, pieceOf, productOf, seamAt, seams, titleOf, wornCaptions, type CaptionStyle, type Clip, type Project, type Sequence, type ShelfContents, type ShelfKind,
} from '@cutroom/core';
import { captionTrack } from '../editor/panels/captions/lines';

/** Everything that is made in the editor. A template is made by the server, out of the saved project, and a macro of the steps in the history. */
export type Takeable = Exclude<ShelfKind, 'template' | 'macro'>;
export type Taken = { [K in Takeable]: { kind: K; content: ShelfContents[K]; /** What it could be called. */ name: string } }[Takeable];

const hasLook = (clip: Clip): boolean => clip.kind !== 'audio' && isGraded(clip.color);

/** Says what is missing. Null when there is something to save. */
export function lacks(kind: Takeable, project: Project, seq: Sequence, clips: Clip[]): string | null {
  const seen = clips.some((c) => c.kind !== 'audio');
  switch (kind) {
    case 'caption': return captionTrack(seq)?.clips.length ? null : 'Write captions first, and set them the way you like them';
    case 'title': return clips.some((c) => c.text) ? null : 'Select a title on the timeline first';
    case 'look': return clips.some(hasLook) ? null : seen ? 'This clip has no look and no colour correction yet' : 'Select a clip with a look first';
    case 'effects': return clips.some((c) => c.effects.length) ? null : seen ? 'This clip has no effects yet' : 'Select a clip with effects first';
    case 'piece': return clips.length ? null : 'Select the clips on the timeline first';
    case 'brand': return null;
    case 'product': return project.ad.product.name.trim() ? null : 'Give the product a name first';
  }
}

const words = (text: string, max = 40): string => {
  const line = text.replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  return line.length > max ? line.slice(0, max).replace(/\s+\S*$/, '') : line;
};
const plainName = (name: string): string => name.replace(/\.\w{2,5}$/, '');
const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();

/** What one caption has that the others have not. On the line between two pictures the app has put it there, which is no part of its look. */
function ownStyle(project: Project, seq: Sequence, clip: Clip | undefined): Partial<CaptionStyle> {
  if (!clip) return {};
  const { y, ...style } = clip.caption!.style;
  return y === undefined || seamAt(seams(project, seq, seq), clip) !== undefined ? style : { ...style, y };
}

/** A caption style, wherever it was put together. */
export const captionsAs = (project: Project, content: CaptionStyle): Taken => ({
  kind: 'caption', content: clone(content), name: words(`${CAPTION_PRESETS.find((p) => p.id === content.preset)?.name ?? 'Captions'}, ${project.brand.name || project.name}`),
});

/** Only when nothing is lacking. */
export function take(kind: Takeable, project: Project, seq: Sequence, clips: Clip[]): Taken {
  switch (kind) {
    case 'caption': {
      const track = captionTrack(seq)!;
      return captionsAs(project, { ...(track.captionStyle ? wornCaptions(project, seq, track) : captionPreset('punch')), ...ownStyle(project, seq, clips.find((c) => c.caption)) });
    }
    case 'title': {
      const clip = clips.find((c) => c.text)!;
      return { kind, content: titleOf(clip, seq.fps)!, name: words(clip.text!.text) };
    }
    case 'look': {
      const { color, name } = clips.find(hasLook)!;
      const file = color.lut ? project.assets[color.lut] : undefined;
      return { kind, content: clone({ ...color, enabled: true }), name: words(`${look(color.lut)?.name ?? (file ? plainName(file.name) : 'Look')}, ${plainName(name)}`) };
    }
    case 'effects': {
      const clip = clips.find((c) => c.effects.length)!;
      return { kind, content: effectsOf(clip, seq.fps), name: words(sentence(clip.effects.map((e) => effectDef(e.type)?.name ?? e.type).join(', '))) };
    }
    case 'piece': return { kind, content: pieceOf(project, seq, clips.map((c) => c.id))!, name: words(clips.find((c) => c.text)?.text!.text ?? plainName(clips[0]!.name)) || 'Piece' };
    case 'brand': return { kind, content: clone(project.brand), name: words(project.brand.name || project.name) };
    case 'product': return { kind, content: productOf(project), name: words(project.ad.product.name, 80) };
  }
}

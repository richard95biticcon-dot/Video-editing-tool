/** Which font a style really means, and making sure it is there before a frame is drawn for good. */
import { DEFAULT_CAPTION_PRESET, FONTS, captionPreset, cardFields, cardTexts, displayWord, nearestWeight, type CaptionStyle, type Clip, type FontFamily, type Project, type TextStyle, type Track } from '@cutroom/core';

const FALLBACK: Record<FontFamily['mood'], string> = {
  clean: 'system-ui, sans-serif',
  loud: 'Impact, system-ui, sans-serif',
  elegant: 'Georgia, serif',
  playful: 'system-ui, sans-serif',
  technical: 'ui-monospace, monospace',
};

/** CSS font for a style. "Variable" is the name the variable-font packages register the same family under. */
export function cssFont(style: Pick<TextStyle, 'font' | 'weight' | 'italic'>, pixels: number): string {
  const family = style.font.replace(/["\\]/g, '');
  const mood = FONTS.find((f) => f.family === style.font)?.mood ?? 'clean';
  return `${style.italic ? 'italic ' : ''}${nearestWeight(style.font, style.weight)} ${pixels}px "${family}", "${family} Variable", ${FALLBACK[mood]}`;
}

const faces = (): FontFaceSet => (typeof document === 'undefined' ? (globalThis as unknown as { fonts: FontFaceSet }).fonts : document.fonts);

let arrivals = 0;
let listening = false;

/** Changes when a font arrives, so text painted with a stand-in is painted again. */
export function fontVersion(): string {
  const set = faces();
  if (!listening) {
    listening = true;
    set.addEventListener('loadingdone', () => arrivals++);
  }
  return `${arrivals}.${set.size}`;
}

/** The track sets the style of its captions and a clip may override parts of it. */
export const captionStyleOf = (track: Track, clip: Clip): CaptionStyle => ({ ...(track.captionStyle ?? captionPreset(DEFAULT_CAPTION_PRESET)), ...clip.caption?.style });

/** Everything on a ready-made graphic is written in one of these. */
const CARD_WEIGHTS = [500, 600, 700, 800, 900];

/** Resolves once every font face the sequence uses, nested sequences included, can be drawn with. */
export async function loadFonts(project: Project, sequenceId: string): Promise<void> {
  const wanted = new Map<string, { family: string; letters: Set<string> }>();
  const seen = new Set<string>();
  const want = (style: Pick<TextStyle, 'font' | 'weight' | 'italic'>, text: string) => {
    const font = cssFont(style, 64);
    const entry = wanted.get(font) ?? { family: style.font, letters: new Set<string>() };
    // Families come split by alphabet, so the letters decide which files are needed.
    for (const letter of text + text.toUpperCase()) entry.letters.add(letter);
    wanted.set(font, entry);
  };
  const visit = (id: string) => {
    const seq = project.sequences[id];
    if (!seq || seen.has(id)) return;
    seen.add(id);
    for (const track of seq.tracks) {
      for (const clip of track.clips) {
        if (clip.text) want(clip.text.style, clip.text.text);
        if (clip.caption) want(captionStyleOf(track, clip), clip.caption.words.map((w) => displayWord(w.text, false)).join(' '));
        if (clip.card) for (const weight of CARD_WEIGHTS) want({ font: cardFields(clip.card).text('font'), weight, italic: false }, `${cardTexts(clip.card).join(' ')} 0123456789:%/`);
        if (clip.sequenceId) visit(clip.sequenceId);
      }
    }
  };
  visit(sequenceId);
  await Promise.all(
    [...wanted].map(async ([font, { family, letters }]) => {
      try {
        await faces().load(font, [...letters].join(''));
      } catch {
        throw new Error(`The font "${family}" could not be loaded, so the text would come out in a different one. Check that the app is still running and try again.`);
      }
    }),
  );
  arrivals++;
}

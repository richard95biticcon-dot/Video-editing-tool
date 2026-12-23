import { z } from 'zod';
import { EASE_NAMES } from '../ease';
import { FONT_NAMES } from '../fonts';
import { KEPT, MOST_KEPT } from '../kept';
import { MOTIONS } from '../motion';

export const font = z.string().min(1).max(120).describe(`One of ${FONT_NAMES.join(', ')}, or the family of a font file in the media library.`);

const seconds = (what: string) => z.number().finite().min(0).describe(what);

export const at = seconds('Timeline position in seconds.');
/** One call can go to several timelines, and each is of another length. */
export const toEnd = z.boolean().optional().describe('Until the video ends, in place of duration: a handle, small print, a logo.');
export const hex = z.string().regex(/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/, 'Use #rrggbb or #rrggbbaa.');
export const clipIds = z.array(z.string()).min(1).describe('Clip ids.');
export const ripple = z
  .enum(['none', 'track', 'all'])
  .describe('What happens to later clips. "all" keeps everything in step: the main track closes up or makes room, and what lies over it goes along with its footage. "track" shifts only this track, "none" nothing.');
export const alone = z.boolean().describe('Only this clip; the sound or picture linked to it stays as it is.');
export const beat = z.enum(['hook', 'problem', 'agitate', 'turn', 'mechanism', 'demo', 'benefit', 'proof', 'objection', 'comparison', 'story', 'offer', 'cta']).describe('Story beat this clip serves.');
export const trackRole = z.enum(['main', 'broll', 'overlay', 'captions', 'voice', 'music', 'sfx']);
export const fit = z.enum(['cover', 'contain', 'stretch', 'none']).describe('cover fills the frame and crops; contain shows everything.');
export const blend = z.enum(['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'add', 'subtract', 'hue', 'saturation', 'color', 'luminosity']);

export const ease = z.union([
  z.enum(EASE_NAMES as [string, ...string[]]),
  z.tuple([z.number().min(0).max(1), z.number(), z.number().min(0).max(1), z.number()]),
]).describe('Named easing or a cubic bezier [x1,y1,x2,y2].');

const entrances = MOTIONS.filter((m) => m.kind === 'inout').map((m) => m.id) as [string, ...string[]];
const loops = MOTIONS.filter((m) => m.kind !== 'inout').map((m) => m.id) as [string, ...string[]];
const strength = z.number().min(0).max(2).optional().describe('1 = as designed.');

export const motionIn = z.object({ id: z.enum(entrances), seconds: z.number().min(0.05).max(5).optional(), strength });
export const motionLoop = z.object({ id: z.enum(loops), seconds: z.number().min(0.1).max(20).optional().describe('Loop period; ignored by camera moves, which span the clip.'), strength });

export const stroke = z.object({ color: hex, width: z.number().min(0).max(80) }).partial();
export const shadow = z.object({ enabled: z.boolean(), color: hex, blur: z.number().min(0).max(200), x: z.number().min(-200).max(200), y: z.number().min(-200).max(200) }).partial();

export const textStyle = z
  .object({
    font,
    weight: z.number().min(100).max(900),
    italic: z.boolean(),
    size: z.number().min(4).max(1000).describe('Pixels when the short side of the frame is 1080.'),
    lineHeight: z.number().min(0.5).max(3),
    tracking: z.number().min(-200).max(1000).describe('Letter spacing in thousandths of an em.'),
    align: z.enum(['left', 'center', 'right']),
    uppercase: z.boolean(),
    fill: hex,
    fillTo: hex.nullable().describe('Second colour for a gradient fill; null for a plain one.'),
    stroke,
    shadow,
    box: z.object({ mode: z.enum(['none', 'block', 'line']), color: hex, padX: z.number().min(0).max(300), padY: z.number().min(0).max(300), radius: z.number().min(0).max(999) }).partial(),
    accent: hex.describe('Colour of words wrapped in *asterisks*.'),
  })
  .partial();

export const captionStyle = textStyle.extend({
  accent: hex.optional().describe('Colour of highlighted words, such as numbers.'),
  animation: z.enum(['none', 'highlight', 'box', 'pop', 'karaoke', 'reveal', 'single']).optional().describe('How they follow the voice. karaoke: the whole phrase is there, dimmed, and its words light up as they are said and stay lit. reveal: words appear as they are said. single: one word at a time.'),
  activeColor: hex.optional().describe('Colour of the word that is being said.'),
  activeBox: hex.optional().describe('Colour behind it, with the animation "box".'),
  maxWords: z.number().int().min(1).max(12).optional(),
  maxLines: z.number().int().min(1).max(4).optional(),
  y: z.number().min(-0.5).max(0.5).optional().describe('Vertical centre; 0 is mid-frame, 0.2 is lower third.'),
  width: z.number().min(0.1).max(1).optional(),
});

export const wheel = z.object({ r: z.number().min(-1).max(1), g: z.number().min(-1).max(1), b: z.number().min(-1).max(1), y: z.number().min(-1).max(1).describe('Level.') }).partial();
const unit = z.number().min(-1).max(1);
const curve = z.array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])).min(2).max(16);

export const grade = z
  .object({
    enabled: z.boolean(),
    exposure: z.number().min(-3).max(3).describe('Stops.'),
    contrast: unit, highlights: unit, shadows: unit, whites: unit, blacks: unit,
    temperature: unit.describe('Negative is cooler, positive warmer.'),
    tint: unit.describe('Negative is greener, positive more magenta.'),
    vibrance: unit, saturation: unit,
    hue: z.number().min(-180).max(180),
    lift: wheel.describe('Shadows wheel.'), gamma: wheel.describe('Midtones wheel.'), gain: wheel.describe('Highlights wheel.'),
    curves: z.object({ master: curve, r: curve, g: curve, b: curve }).partial(),
    bands: z.array(z.object({ id: z.string(), hue: z.number(), range: z.number().min(1).max(180), hueShift: z.number().min(-180).max(180), saturation: unit, luminance: unit })).max(8),
    keep: z.array(z.object({
      color: hex.describe('As it is in the file, before grading; read it with read_colors.'),
      range: z.number().min(0).max(1).default(KEPT.range).describe('How much that is like it stays too.'),
      softness: z.number().min(0).max(1).default(KEPT.softness),
      as: hex.optional().describe('Its true colour, such as that of the packaging: the tone is moved there.'),
    })).max(MOST_KEPT).describe('Colours that the look, saturation, wheels, curves and hues leave alone: the product. Replaces the list; [] ends it. With saturation -1 everything else is grey.'),
    lut: z.string().nullable().describe('Look id, or the id of an imported .cube file. null removes it.'),
    lutMix: z.number().min(0).max(1),
  })
  .partial();

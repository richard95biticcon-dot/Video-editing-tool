/** What to ask of the picture, video, voice and music models. The craft of the shot library goes into every request. */
import type { AdWorkspace, Asset, BrandKit, ModelInfo } from '@cutroom/core';
import { getShot } from '@cutroom/core/marketing';
import { fittingSettings } from '../../../ai/fitting';
import type { MakeRequest } from '../../../ai/generate';
import { KEEP_PRODUCT } from '../../../casting/request';
import type { Facts } from '../craft/facts';
import type { Speaking } from '../craft/voices';
import { lower, upper } from '../craft/wording';

const KEEP = `The product is the one in the reference picture. ${KEEP_PRODUCT}`;
const phone = (aspect: string): string => `One frame of a ${aspect === '16:9' ? 'wide' : aspect === '1:1' ? 'square' : 'vertical'} video filmed on a phone in a real home or workplace: natural light, true colours, small imperfections, nothing staged. No text, captions, logos or watermarks in the picture. Keep the upper third calm, because text goes there.`;

const bare = (text: string): string => text.trim().replace(/[.\s]+$/, '');
const short = (text: string, max = 60): string => (text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text);

/** The product pictures a model gets to see: the clean one first, three at most. */
export function productPictures(ad: AdWorkspace, assets: Record<string, Asset>): string[] {
  const pictures = ad.product.imageAssetIds.flatMap((id) => (assets[id]?.kind === 'image' && assets[id].status === 'ready' ? [assets[id]] : []));
  return [...pictures.filter((a) => !a.hasAlpha), ...pictures.filter((a) => a.hasAlpha)].slice(0, 3).map((a) => a.id);
}

export interface Wish {
  /** The card. With what is seen it names the file, in the library and in the price question. */
  name: string;
  /** What we see, as written on the card. */
  visual: string;
  shotId: string | null;
  aspect: string;
  seconds?: number;
}

const placeOf = ({ kind }: Facts): string => (kind === 'consumable' ? 'on a bathroom shelf or kitchen counter, wherever it is really used' : kind === 'software' ? 'on a desk with a laptop and a half-finished coffee' : 'in the room it is really used in');

/** A customer who speaks for the product is filmed, never made up. */
export const staysReal = ({ visual, shotId }: Pick<Wish, 'visual' | 'shotId'>): boolean => shotId === 'customer-testimonial' && /\bcustomer/i.test(visual);

/** What to ask for: the words on the card, or the quiet shot that can lie under what a customer says. */
const seenIn = (wish: Wish, facts: Facts): string => (staysReal(wish) ? `${upper(facts.product)} ${placeOf(facts)}. A mug and keys beside it, nobody in frame` : bare(wish.visual));

/** Whether the product has to be in this picture. A scene from before the product must not show it. */
const showsProduct = (visual: string, facts: Facts): boolean => {
  const text = visual.toLowerCase();
  return text.includes(facts.product.toLowerCase()) || text.includes(facts.name.toLowerCase()) || /\b(?:the product|product pictures?|packshot)\b/.test(text);
};

const light = (shotId: string | null): string => {
  // The library's prompts name lens, light and framing after the first sentence. The first one is about their own example.
  const [, ...rest] = getShot(shotId ?? '')?.prompt.split(/(?<=\.)\s+/) ?? [];
  return rest.filter((s) => !/\{\w+\}|vertical framing/i.test(s)).slice(0, 2).join(' ');
};

export function pictureRequest(wish: Wish, ad: AdWorkspace, facts: Facts, assets: Record<string, Asset>): MakeRequest {
  const visual = seenIn(wish, facts);
  const seen = showsProduct(visual, facts) ? productPictures(ad, assets) : [];
  const prompt = [`${visual}.`, light(wish.shotId), phone(wish.aspect), ...(seen.length ? [KEEP] : [])].filter(Boolean).join(' ');
  const base = { name: short(`${wish.name}: ${visual}`), prompt, role: 'broll' as const, tags: ['ad'], params: { aspect: wish.aspect } };
  return seen.length ? { ...base, capability: 'edit-image', inputs: { image: seen[0]!, ...(seen.length > 1 ? { references: seen.slice(1) } : {}) } } : { ...base, capability: 'text-to-image' };
}

/** Video starts from the picture on the card when there is one, because then the first frame is known before it is paid for. */
export function videoRequest(wish: Wish, ad: AdWorkspace, facts: Facts, assets: Record<string, Asset>, stillId: string | null): MakeRequest {
  const still = stillId && assets[stillId]?.kind === 'image' ? stillId : null;
  const camera = getShot(wish.shotId ?? '')?.camera ?? 'handheld, almost still';
  const visual = seenIn(wish, facts);
  const prompt = `${visual}. Camera: ${camera}. Real movement at normal speed, one continuous take, natural light. ${still ? 'Start exactly on the given picture and keep everything in it looking the same.' : phone(wish.aspect)}`;
  const base = { name: short(`${wish.name}: ${visual}`), prompt, role: 'broll' as const, tags: ['ad'], params: { aspect: wish.aspect, seconds: Math.max(3, Math.min(10, Math.ceil(wish.seconds ?? 4))) } };
  if (still) return { ...base, capability: 'image-to-video', inputs: { image: still } };
  const seen = showsProduct(visual, facts) ? productPictures(ad, assets) : [];
  return { ...base, capability: 'text-to-video', ...(seen.length ? { inputs: { references: seen } } : {}) };
}

/** `voiceId`: of somebody who speaks with another voice than the ad. */
export const voiceRequest = (text: string, name: string, model: ModelInfo, voiceId?: string | null): MakeRequest =>
  ({ capability: 'voiceover', name: short(name), prompt: text.trim(), role: 'voiceover', tags: ['ad'], modelId: model.id, params: { ...fittingSettings(model), ...(voiceId ? { voiceId } : {}) } });

/** The voice a line gets when nothing else is said: the one chosen for the ads, the brand's, or the model's own. */
export const voiceIn = (model: ModelInfo): string | null => String(fittingSettings(model).voiceId ?? model.params.find((p) => p.key === 'voiceId')?.default ?? '') || null;

/** How a line would sound that is made now. */
export const voiceNow = (model: ModelInfo): Speaking => ({ provider: model.provider, voiceId: voiceIn(model), speed: Number(fittingSettings(model).speed ?? 1) });

// ---------------------------------------------------------------------------------------------------------------------
// Pictures of the product itself

export interface SceneIdea {
  name: string;
  prompt: string;
}

/** Places an ad needs a product in, whatever it is. The details come from the product. */
export function sceneIdeas(facts: Facts, brand: BrandKit): SceneIdea[] {
  const [, , accent] = brand.colors;
  return [
    { name: 'Where it is used', prompt: `Standing ${placeOf(facts)}, in soft morning light from a window, everyday things around it slightly out of focus.` },
    { name: 'In use', prompt: 'Held or used by a pair of hands in the middle of the job it is made for, seen from the shoulder of the person using it.' },
    { name: 'Plain colour', prompt: `On a seamless backdrop in ${accent && accent !== '#ffffff' ? `the colour ${accent}` : 'one warm, light colour'}, one soft shadow, plenty of empty space above it.` },
    { name: 'Hard sunlight', prompt: 'On pale stone in hard afternoon sun, with a crisp long shadow and the shadow of a plant across it.' },
    { name: 'On the doorstep', prompt: 'In its opened delivery box on a doorstep, packing paper pushed aside.' },
    { name: 'From above', prompt: 'Seen from directly above on a wooden table with the few things it belongs with, evenly spaced.' },
  ];
}

export const ANGLES_OF_VIEW: SceneIdea[] = [
  { name: 'From the side', prompt: 'The same product seen exactly from the side, on the same background.' },
  { name: 'From above', prompt: 'The same product seen from directly above, on the same background.' },
  { name: 'From the back', prompt: 'The same product turned around so that its back shows, on the same background.' },
  { name: 'Close up', prompt: 'A close-up of the most interesting detail of the same product, filling the frame, so that the material can almost be felt.' },
  { name: 'In a hand', prompt: 'The same product held up in one hand, so that its real size is clear, on the same background.' },
];

export function sceneRequest(assetId: string, others: string[], idea: SceneIdea, aspect: string, productName: string): MakeRequest {
  return {
    capability: 'edit-image', name: short(`${productName}, ${lower(idea.name)}`), role: 'product', tags: ['ad', 'scene'],
    prompt: `${idea.prompt} ${KEEP} A real photograph, not a rendering. No added text, logos or people's faces.`,
    inputs: { image: assetId, ...(others.length ? { references: others.slice(0, 2) } : {}) }, params: { aspect },
  };
}

export type Mood = 'upbeat' | 'chill' | 'driving' | 'warm' | 'tense';
export const MOODS: { id: Mood; name: string; about: string }[] = [
  { id: 'upbeat', name: 'Upbeat', about: 'Light and moving. The safe choice for demos and lists.' },
  { id: 'warm', name: 'Warm', about: 'Soft and close, for stories and reviews.' },
  { id: 'driving', name: 'Driving', about: 'A steady push, for comparisons and offers.' },
  { id: 'chill', name: 'Calm', about: 'Stays out of the way of the voice.' },
  { id: 'tense', name: 'Tense', about: 'Holds a question open, for problems and tests.' },
];

export function musicRequest(mood: Mood, seconds: number, modelId: string | undefined, wish = ''): MakeRequest {
  const { about } = MOODS.find((m) => m.id === mood)!;
  return {
    capability: 'music', name: `${MOODS.find((m) => m.id === mood)!.name} bed`, role: 'music', tags: ['ad'], ...(modelId ? { modelId } : {}),
    prompt: wish.trim() || `Instrumental background music for a short ad. ${about} Starts at once without an intro, leaves room for a voice, ends cleanly.`,
    params: { mood, seconds: Math.max(10, Math.min(120, Math.ceil(seconds))) },
  };
}

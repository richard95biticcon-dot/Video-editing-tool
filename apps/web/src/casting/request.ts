/** Somebody in front of the camera, with the product in their hands or on them: what to ask of a picture model, and what it is asked with. */
import type { Asset, ModelInfo, Project } from '@cutroom/core';
import { bareName } from '../editor/inspector/requests';
import type { MakeRequest } from '../ai/generate';

/** Models change a product when they are not told not to. */
export const KEEP_PRODUCT = 'Keep its shape, proportions, colour, material and any writing on it exactly as they are there.';

export type WayId = 'holds' | 'uses' | 'wears' | 'beside' | 'talks';

interface Way {
  id: WayId;
  name: string;
  /** What the person does. {it} is the product. */
  does: string;
  framing: string;
}

export const WAYS: readonly Way[] = [
  { id: 'holds', name: 'Holds it up', does: 'holds {it} up beside the face with one hand, its front turned to the camera, as large as it really is', framing: 'seen from the chest up' },
  { id: 'uses', name: 'Uses it', does: 'is using {it} the way it is meant to be used, and looks up from it into the camera', framing: 'seen from the waist up' },
  { id: 'wears', name: 'Wears it', does: 'wears {it}. It fits the way it would on this body, with real folds, and all of it can be seen', framing: 'seen from head to knee' },
  { id: 'beside', name: 'Sits next to it', does: 'sits at a table on which {it} stands within reach, its front turned to the camera', framing: 'seen from the waist up' },
  { id: 'talks', name: 'Only talks', does: 'talks to the camera, one hand in the middle of a gesture', framing: 'seen from the chest up' },
];
export const wayOf = (id: WayId): Way => WAYS.find((w) => w.id === id)!;

type Idea = readonly [name: string, text: string];

export const LOOKS: readonly Idea[] = [
  ['Woman, 28', 'A woman of 28 with dark curly hair tied back, hardly any make-up, a washed-out grey sweatshirt'],
  ['Man, 45', 'A man of 45 with short grey hair, glasses and a three-day beard, a dark blue work shirt'],
  ['Woman, 62', 'A woman of 62 with a silver bob and laughter lines, a linen blouse'],
  ['Man, 24', 'A man of 24 with short locs and a small moustache, a plain white T-shirt'],
  ['Woman, 37', 'A woman of 37 with straight black hair to the shoulder, freckles, a green knitted jumper'],
];

export const PLACES: readonly Idea[] = [
  ['Kitchen', 'In a lived-in kitchen in the morning, a window on the left'],
  ['Bathroom', 'In a small bathroom in front of the mirror, soft light from above'],
  ['Sofa', 'On a sofa in a living room, evening light from a lamp'],
  ['Car', 'In the driver’s seat of a parked car, daylight through the windshield'],
  ['Outside', 'On a quiet street in open shade'],
  ['Desk', 'At a desk with a laptop and a half-finished coffee'],
  ['Plain wall', 'In front of a plain light wall, soft daylight from the side'],
];

/** Somebody the people the ad is for would recognise as one of them. Null when nobody has said who that is. */
export function oneOfThem({ ad }: Pick<Project, 'ad'>): Idea | null {
  const name = ad.product.audiences[0]?.name.trim();
  return name ? ['Like your customers', `Somebody you would meet among these people: ${name}. About 35, in plain everyday clothes`] : null;
}

export interface Casting {
  /** A photo of the person. Null for somebody who is made up. */
  photo: string | null;
  /** What somebody who is made up looks like. */
  looks: string;
  /** Pictures of the product, the clearest one first. None: the person is alone. */
  products: string[];
  productName: string;
  way: WayId;
  place: string;
}

const bare = (text: string): string => text.trim().replace(/[.\s]+$/, '');
const sentence = (text: string): string => (bare(text) ? `${bare(text)}.` : '');
const short = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text);

/** Without a product there is nothing to hold. */
export const wayFor = ({ way, products }: Pick<Casting, 'way' | 'products'>): Way => wayOf(products.length ? way : 'talks');

export function castingPrompt(casting: Casting): string {
  const { photo, looks, products, productName, place } = casting;
  const { id, does, framing } = wayFor(casting);
  const it = bare(productName) || 'the product';
  const [first, those] = photo ? [' in the first picture', products.length > 1 ? 'other pictures' : 'second picture'] : ['', products.length > 1 ? 'pictures' : 'picture'];
  return [
    photo ? `The person is the one${first}. Keep the face, hair, skin, age and build exactly as they are there.` : `The person: ${bare(looks) || 'an ordinary adult of about 35 in plain everyday clothes'}. An adult nobody knows from anywhere.`,
    products.length > 0 && `${it === 'the product' ? 'The product' : `${it[0]!.toUpperCase()}${it.slice(1)}`} is the one in the ${those}. ${KEEP_PRODUCT}`,
    `The person ${does.replace('{it}', it)}.`,
    id === 'wears' && photo && 'It takes the place of what they wore there. Everything else they wear stays.',
    sentence(place),
    `One photograph taken with a phone, ${framing}, in natural light with true colours, real skin and small imperfections, nothing staged.`,
    'The whole face is turned to the camera, the eyes look into the lens, the mouth is relaxed, and nothing is in front of it.',
    products.length > 0 && 'The hands have five fingers and really touch what they hold.',
    'Calm space above the head, because text goes there. No added text, captions, logos or watermarks.',
  ].filter(Boolean).join(' ');
}

/** What somebody who is made up looks like, read back from what their picture was asked for with. */
export const looksIn = (prompt: string): string | null => /The person: ([^]*?)\. An adult nobody knows/.exec(prompt)?.[1] ?? null;

/** The person first, because models that put a product into a hand expect them there. */
const picturesOf = ({ photo, products }: Pick<Casting, 'photo' | 'products'>): string[] => [...(photo ? [photo] : []), ...products];

export const capabilityFor = (casting: Pick<Casting, 'photo' | 'products'>): 'edit-image' | 'text-to-image' => (picturesOf(casting).length ? 'edit-image' : 'text-to-image');

/** Whether a model can be given everything the picture is made from. */
export function canCast({ inputs: { required, optional } }: Pick<ModelInfo, 'inputs'>, casting: Pick<Casting, 'photo' | 'products'>): boolean {
  if (!picturesOf(casting).length) return true;
  // Without references a model changes the scene around one thing, and never brings a person and a product together.
  if (required.includes('references')) return casting.photo !== null && casting.products.length > 0;
  return optional.includes('references');
}

export function castingRequest(casting: Casting, model: ModelInfo, aspect: string, assets: Project['assets']): MakeRequest {
  const [image, ...others] = picturesOf(casting);
  const references = others.slice(0, model.inputs.maxReferences ?? 1);
  const who = casting.photo ? bareName(assets[casting.photo]?.name ?? 'Somebody') : bare(casting.looks.split(/[,.]/)[0]!).replace(/^an? (.)/i, (_, first: string) => first.toUpperCase()) || 'Somebody';
  return {
    capability: model.capability, modelId: model.id, name: `${short(who, 40)}, ${wayFor(casting).name.toLowerCase()}`, prompt: castingPrompt(casting), role: 'talking-head', tags: ['person'],
    ...(image ? { inputs: { image, ...(references.length ? { references } : {}) } } : {}),
    ...(model.params.some((p) => p.key === 'aspect') ? { params: { aspect } } : {}),
  };
}

/** Pictures of people who can stand in front of the camera, the newest first. */
export const peopleIn = (assets: Project['assets']): Asset[] =>
  Object.values(assets).filter(({ kind, role, status }) => kind === 'image' && role === 'talking-head' && status !== 'error' && status !== 'offline').sort((a, b) => b.createdAt - a.createdAt);

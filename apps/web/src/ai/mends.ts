/** A new shot for the bad part of a clip: which models can make it, what to ask them for, and what has to be said about the result. */
import type { Asset, Capability, Mend, ModelInfo, Project } from '@cutroom/core';
import { bareName, shapeLike } from '../editor/inspector/requests';
import type { MakeRequest } from './generate';
import { lengthFor, type Params } from './outcome';

type Shape = Pick<Asset, 'width' | 'height'>;

const settingOf = (model: ModelInfo, key: string) => model.params.find((p) => p.key === key);

/** Whether it films from one picture to another, in the shape of this footage. */
export function canMend(model: ModelInfo, { width, height }: Shape): boolean {
  if (![...model.inputs.required, ...model.inputs.optional].includes('endImage')) return false;
  const { aspect } = shapeLike(model, { width, height });
  if (!aspect || aspect === 'auto') return true;
  const [w = 1, h = 1] = aspect.split(':').map(Number);
  return Math.abs(Math.log((w / h) / (width / height))) < 0.03;
}

const LINES: Record<string, number> = { '2k': 1440, '4k': 2160 };
const linesOf = (name: string | number): number => LINES[String(name).toLowerCase()] ?? Number.parseInt(String(name), 10);

/** The settings that follow from the footage. `sharp` is the shortest side of a picture that is as sharp as what lies around it. */
export function mendSettings(model: ModelInfo, footage: Shape, { seconds }: Mend, sharp: number): Params {
  const length = settingOf(model, 'seconds');
  const sizes = (settingOf(model, 'resolution')?.options ?? []).map((o) => o.value).sort((a, b) => linesOf(a) - linesOf(b));
  const resolution = sizes.find((size) => linesOf(size) >= sharp * 0.95) ?? sizes.at(-1);
  return {
    ...shapeLike(model, footage),
    ...(length ? { seconds: lengthFor(length, seconds) } : {}),
    ...(resolution === undefined ? {} : { resolution }),
    // It is laid over the footage without its sound, so that is not paid for where it costs extra.
    ...(settingOf(model, 'audio') ? { audio: false } : {}),
  };
}

/** No sharper than the footage is, and no sharper than anyone can see in this video. */
export const sharpnessOf = (footage: Shape, video: Shape): number => Math.min(footage.width, footage.height, Math.min(video.width, video.height));

/** What a request needs besides its model, words and settings. The two pictures are only taken out of the footage once the price is agreed. */
export const mendRequest = (footage: Asset, { last }: Mend): Pick<MakeRequest, 'capability' | 'name' | 'role' | 'binId' | 'later'> => ({
  capability: 'image-to-video', name: `${bareName(footage.name)}, mended`, role: footage.role ?? 'broll', binId: footage.binId,
  later: { inputs: last === null ? ['image'] : ['image', 'endImage'], width: footage.width, height: footage.height },
});

const FILMS = new Set<string>(['text-to-video', 'image-to-video'] satisfies Capability[]);

/** The words that made some footage, also when it was sharpened or changed since. For what was filmed: what it shows. */
export function wordsOf({ ai, description = '' }: Asset, assets: Project['assets']): string {
  if (ai?.prompt && FILMS.has(ai.capability)) return ai.prompt;
  const before = ai?.sourceAssetIds?.flatMap((id) => assets[id] ?? []).find((a) => a.kind === 'video');
  return before ? wordsOf(before, assets) : description;
}

const PEOPLE = new Set<Asset['role']>(['talking-head', 'testimonial']);

/** What is true of the footage and goes for a shot that goes on from it as well: what it may be used for, and that somebody in it does what they never did. */
export function handedOn({ rights, syntheticPerson, role, faces }: Asset): Pick<Asset, 'rights' | 'syntheticPerson'> {
  const somebody = syntheticPerson || PEOPLE.has(role) || faces?.samples.some((boxes) => boxes.length > 0);
  return { ...(rights ? { rights } : {}), ...(somebody ? { syntheticPerson: true } : {}) };
}

const seconds = (n: number): string => String(Number(n.toFixed(1)));

/** Says so when the new shot is not as long as its place. */
export function pace(request: Pick<MakeRequest, 'params'>, mend: Mend): string | null {
  const length = Number(request.params?.seconds);
  if (!length || Math.abs(length / mend.seconds - 1) < 0.05) return null;
  return `It is made ${seconds(length)} seconds long and plays ${length > mend.seconds ? 'faster' : 'slower'} here, so that it arrives in time.`;
}

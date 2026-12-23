/** Whoever is in a photo has a say in it. What was agreed is noted with the rights of the photo, so that nobody is asked twice and it can be shown to whoever wants to know. */
import { isMadeByAi, type Asset, type Capability, type Project } from '@cutroom/core';
import type { MakeRequest } from '../ai/generate';

const AGREED = 'The person agreed to be shown with AI';

export const hasAgreed = ({ rights }: Pick<Asset, 'rights'>): boolean => rights?.license?.includes(AGREED) ?? false;

/** Filed as a picture or video of somebody. */
export const showsPeople = ({ role }: Pick<Asset, 'role'>): boolean => role === 'talking-head' || role === 'testimonial';

/** Whether `found` holds for the picture, or for a picture of somebody that it was made from. */
function anyOf(asset: Asset, assets: Project['assets'], found: (a: Asset) => boolean, enough: (a: Asset) => boolean = () => false): boolean {
  const seen = new Set<string>();
  const look = (a: Asset): boolean => {
    if (seen.has(a.id) || enough(a)) return false;
    seen.add(a.id);
    return found(a) || (a.ai?.sourceAssetIds ?? []).flatMap((id) => assets[id] ?? []).some((from) => from.kind === 'image' && showsPeople(from) && look(from));
  };
  return look(asset);
}
const isPhoto = (asset: Asset): boolean => !isMadeByAi(asset);

/** Whether somebody who exists can be seen: in a photo, or in what was made from one. */
export const isSomebody = (asset: Asset, assets: Project['assets']): boolean => anyOf(asset, assets, isPhoto);

/** Nobody who exists is made to say or hold something without having agreed. Whoever agreed did so for everything that is made from their photo. */
export const mayPerform = (asset: Asset, assets: Project['assets']): boolean => !anyOf(asset, assets, isPhoto, hasAgreed);

export function withAgreement({ rights }: Pick<Asset, 'rights'>, agreed: boolean): NonNullable<Asset['rights']> | null {
  const { license = '', ...rest } = rights ?? { source: '' };
  const others = license.split('. ').filter((part) => part && part !== AGREED);
  const next = [...others, ...(agreed ? [AGREED] : [])].join('. ');
  return next || Object.values(rest).some(Boolean) ? { ...rest, ...(next ? { license: next } : {}) } : null;
}

/** They paint people anew. A presenter is always a person, whatever the picture is filed as. */
const PAINTS: ReadonlySet<Capability> = new Set(['edit-image', 'image-to-video', 'text-to-video']);

/** Everybody who exists and would be shown doing something they have not done. */
export function peopleShown({ capability, inputs: { image, endImage, references = [] } = {} }: Pick<MakeRequest, 'capability' | 'inputs'>, assets: Project['assets']): Asset[] {
  const pictures = [image, endImage, ...references].flatMap((id) => assets[id ?? ''] ?? []);
  return [...new Set(pictures)].filter((a) => (capability === 'avatar' || (PAINTS.has(capability) && showsPeople(a))) && isSomebody(a, assets));
}

/** Those of them nobody has asked. */
export const unasked = (requests: readonly Pick<MakeRequest, 'capability' | 'inputs'>[], assets: Project['assets']): Asset[] =>
  [...new Set(requests.flatMap((r) => peopleShown(r, assets)))].filter((a) => !mayPerform(a, assets));

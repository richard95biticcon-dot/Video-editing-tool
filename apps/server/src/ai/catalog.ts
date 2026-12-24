/** Everything the app can make, and with which service. Models live beside the code that talks to their vendor, in vendors/. */
import { suitedFor, type Capability, type ModelInfo, type ProviderId } from '@cutroom/core';
import { ServerError } from '../contracts';
import type { Model, Vendor } from './model';
import { elevenlabs } from './vendors/elevenlabs';
import { fal } from './vendors/fal';
import { google } from './vendors/google';
import { hedra } from './vendors/hedra';
import { heygen } from './vendors/heygen';
import { local } from './vendors/local';
import { openai } from './vendors/openai';
import { pexels } from './vendors/pexels';
import { pixabay } from './vendors/pixabay';

export const VENDORS: Vendor[] = [fal, elevenlabs, google, openai, heygen, hedra, pexels, pixabay, local];
export const MODELS: Model[] = VENDORS.flatMap((v) => v.models);

const PICTURES: ProviderId[] = ['fal', 'google', 'openai', 'hedra'];
const VIDEO: ProviderId[] = ['fal', 'google', 'hedra'];
/** Who does a job best, when nobody picks a model and several services have a key. Free ones are only used when there is no other. */
const ORDER: Record<Capability, ProviderId[]> = {
  'text-to-image': PICTURES,
  'edit-image': PICTURES,
  'remove-background': ['fal'],
  'upscale-image': PICTURES,
  'text-to-video': VIDEO,
  'image-to-video': VIDEO,
  'edit-video': VIDEO,
  'outpaint-video': ['fal'],
  'erase-from-video': ['fal'],
  'upscale-video': VIDEO,
  'remove-video-background': ['fal', 'hedra', 'heygen'],
  'repair-video': ['local'],
  lipsync: ['heygen', 'fal', 'elevenlabs'],
  avatar: ['heygen', 'fal', 'hedra'],
  voiceover: ['elevenlabs', 'fal', 'google', 'heygen'],
  transcribe: ['elevenlabs', 'google', 'fal', 'openai'],
  'sound-effect': ['elevenlabs', 'fal'],
  music: ['elevenlabs', 'fal', 'google'],
  'clean-voice': ['elevenlabs', 'fal'],
  'change-voice': ['elevenlabs', 'fal'],
  'split-sound': ['fal'],
  'clone-voice': ['elevenlabs'],
};

export const CAPABILITIES = Object.keys(ORDER) as [Capability, ...Capability[]];

const rank = ({ capability, provider, isDefault, inBrowser }: Model): number => {
  const place = ORDER[capability].indexOf(provider);
  return (isDefault ? 0 : 100) + (place < 0 ? 50 : place) + (inBrowser ? 5 : 0);
};
const SORTED = MODELS.toSorted((a, b) => rank(a) - rank(b));

export type Connected = (provider: ProviderId) => boolean;
/** Why the service of a model would refuse it as things stand, where that is known. See published/. */
export type Troubled = (modelId: string) => string | undefined;
const healthy: Troubled = () => undefined;

const info = (model: Model, available: boolean): ModelInfo => {
  const { id, provider, capability, name, about, tier, isDefault, needsPrompt, inputs, limits, params, price, free, inBrowser, script, voicesApart } = model;
  return { id, provider, capability, name, about, tier, ...(isDefault && { isDefault }), needsPrompt, inputs, ...(limits && { limits }), params, price, available, ...(free && { free }), ...(inBrowser && { inBrowser }), ...((script || capability === 'voiceover') && { script: true }), ...(voicesApart && { voicesApart }) };
};
export const isAvailable = (model: Model, connected: Connected): boolean => Boolean(model.free) || connected(model.provider);
export function describe(model: Model, connected: Connected, troubled = healthy): ModelInfo {
  const trouble = troubled(model.id);
  return { ...info(model, isAvailable(model, connected)), ...(trouble && { trouble }) };
}

/** In order of preference. */
export const listModels = (connected: Connected, capability?: Capability, troubled = healthy): ModelInfo[] => SORTED.filter((m) => !capability || m.capability === capability).map((m) => describe(m, connected, troubled));

export const findModel = (id: string): Model | undefined => MODELS.find((m) => m.id === id);
export const vendorOf = (provider: ProviderId): Vendor | undefined => VENDORS.find((v) => v.id === provider);

/** The model somebody asked for, or their favourite, or the best one that can run right now and takes a recording of so many seconds. One that its service would refuse comes last. */
export function pickModel(capability: Capability, wanted: string | undefined, favourite: string | undefined, connected: Connected, seconds = 0, troubled = healthy): Model {
  const fitting = SORTED.filter((m) => m.capability === capability);
  if (wanted) {
    const model = fitting.find((m) => m.id === wanted);
    if (model) return model;
    const other = findModel(wanted);
    throw new ServerError('not_found', other ? `${other.name} cannot do this.` : `There is no model called “${wanted}”.`, `Use one of: ${fitting.map((m) => m.id).join(', ')}.`, 404);
  }
  const runs = (m: Model) => isAvailable(m, connected) && Boolean(m.run ?? m.listen);
  const last = (m: Model) => (troubled(m.id) ? 2 : 0) - (m.id === favourite ? 1 : 0);
  const able = fitting.filter(runs).toSorted((a, b) => last(a) - last(b));
  const best = suitedFor(able, seconds) ?? fitting[0];
  if (!best) throw new ServerError('unsupported', 'Nothing here can do this yet.', undefined, 404);
  return best;
}

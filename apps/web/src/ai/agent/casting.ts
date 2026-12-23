/** Somebody in front of the camera: who they are, what they hold, and which lines of the ad they say. */
import type { Asset, Capability, ModelInfo } from '@cutroom/core';
import { assetSheet } from '@cutroom/engine';
import { z } from 'zod';
import { isSomebody } from '../../casting/consent';
import { asPerson } from '../../casting/mark';
import { canCast, capabilityFor, castingRequest, LOOKS, oneOfThem, PLACES, WAYS, type Casting, type WayId } from '../../casting/request';
import { api, ApiFailure, mediaUrl } from '../../lib/api';
import { getProject } from '../../state/project';
import { openCards } from '../../studios/ads/flow';
import { findCard, type Card } from '../../studios/ads/media/card';
import { productPictures, voiceIn } from '../../studios/ads/media/requests';
import { ACTING, filmsPictures, hasPeople, haveThemSay, lastSpeaker, orderFor, soundsReal, untrueIn, voiceOf, type Saying, type Speaker } from '../../studios/ads/media/speaking';
import { openScript } from '../../studios/ads/state';
import { make, modelsFor, pickModel } from '../generate';
import { REFUSED } from './making';
import { id, tool } from './tool';

const SHAPES = ['9:16', '4:5', '1:1', '16:9'] as const;

function pictureOf(assetId: string): Asset {
  const asset = getProject().assets[assetId];
  if (asset?.kind === 'image') return asset;
  throw new ApiFailure('not_found', `There is no picture "${assetId}" in this project.`, 'Take ids from get_library.', 404);
}

/** The model somebody named, or the best one that can do exactly this. */
function modelThat(capability: Capability, does: (model: ModelInfo) => boolean, modelId?: string): ModelInfo {
  const fitting = modelId ? undefined : modelsFor(capability).find((m) => m.available && does(m));
  if (fitting) return fitting;
  const model = pickModel(capability, modelId);
  if (does(model)) return model;
  throw new ApiFailure('unsupported', `${model.name} cannot do this.`, `These can: ${modelsFor(capability).filter(does).map((m) => `${m.id}${m.available ? '' : ' (needs a key)'}`).join(', ')}.`, 422);
}

/** Those somebody named, or every one that has no picture yet. */
function cardsFor(cardIds: string[] | undefined): Card[] {
  const { ad } = getProject();
  if (!cardIds) return openCards(ad, openScript(ad, null));
  return cardIds.map((cardId) => {
    const card = findCard(cardId);
    if (!card) throw new ApiFailure('not_found', `There is no hook or beat "${cardId}".`, 'get_studio lists their ids.', 404);
    return card;
  });
}

export const castingTools = [
  tool({
    name: 'make_person',
    changes: true,
    description:
      'Makes a picture of one person in front of the camera, made up or from a photo, for ads that look as if a customer or creator filmed them: they hold the product up, use it, wear it (clothes, glasses, jewellery), sit next to it, or only talk. The product is taken from its real photos. ' +
      'Afterwards say_on_camera lets them say lines of the ad, and generate with image-to-video lets them move. You are shown the result beside the product. Compare them closely: writing, shape, colour, size, and the hands. Where something is wrong, use generate with edit-image on the result, with the photos of the product as references, and say what has to be put right. ' +
      'Never make somebody known, a child, or somebody real without a photo of them.',
    input: z.object({
      looks: z.string().max(600).optional().describe('Somebody made up: age, hair, face, clothes. Ordinary, and somebody the buyers would take for one of them. Left out: fits the audience of the ad.'),
      photo: id.optional().describe('Instead: a picture of the person, who keeps their face. The person who runs this app is asked whether they agreed.'),
      products: z.array(id).max(3).optional().describe('Photos of the product, the clearest first. Left out: those of the ad. Empty: nobody holds anything.'),
      way: z.enum(WAYS.map((w) => w.id) as [WayId, ...WayId[]]).default('holds'),
      place: z.string().max(300).optional().describe('Where they are, and the light. Left out: a kitchen in the morning.'),
      aspect: z.enum(SHAPES).default('9:16'),
      modelId: z.string().optional(),
    }),
    title: ({ way, products }) => (way === 'talks' || products?.length === 0 ? 'Casting somebody who talks' : 'Casting somebody with the product'),
    async run({ looks, photo, products, way, place, aspect, modelId }, { signal, approve, how }) {
      const project = getProject();
      const { ad, assets } = project;
      const shown = products ?? productPictures(ad, assets);
      [...(photo ? [photo] : []), ...shown].forEach(pictureOf);
      const casting: Casting = { photo: photo ?? null, looks: looks ?? (oneOfThem(project) ?? LOOKS[0]!)[1], products: shown, productName: ad.product.name, way, place: place ?? PLACES[0]![1] };
      const model = modelThat(capabilityFor(casting), (m) => canCast(m, casting), modelId);
      if (photo) asPerson(photo, how);
      const made = await make(castingRequest(casting, model, aspect, assets), { signal, approve, quiet: true });
      if (!made) return REFUSED;
      const person = await made.done;
      signal.throwIfAborted();
      const look = (asset: Asset, cellWidth: number) => assetSheet({ asset, mediaUrl, times: [0], columns: 1, cellWidth, signal });
      const product = assets[shown[0] ?? ''];
      return {
        text: `Ready: ${person.id} "${person.name}", ${person.width}x${person.height}. ${product ? 'The first picture is what was made, the second the real product.' : 'This is what was made.'}`,
        pictures: await Promise.all([look(person, 720), ...(product ? [look(product, 480)] : [])]),
      };
    },
  }),

  tool({
    name: 'get_presenters',
    description: 'Lists the people that a presenter service has ready, and the avatars this account has made of itself there. Pass the id as presenterId in say_on_camera, or as params.avatarId when generating an avatar.',
    input: z.object({ query: z.string().max(100).optional().describe('e.g. "woman kitchen". Every word must match.') }),
    title: () => 'Going through the presenters',
    async run({ query = '' }) {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      const people = (await api.presenters()).filter((p) => words.every((w) => `${p.name} ${p.about}`.toLowerCase().includes(w)));
      return people.length ? people.slice(0, 60).map((p) => `${p.id} ${p.name}: ${[p.about, p.orientation].filter(Boolean).join(', ')}`).join('\n') : 'Nobody matches. Try fewer words.';
    },
  }),

  tool({
    name: 'say_on_camera',
    changes: true,
    description:
      'In an ad: lets one person say the lines of hooks and beats on camera, and puts each film on its card, where it is picture and voice in one. The person is somebody from a picture (make_person, or a photo of somebody who agreed) or a ready-made presenter. Lines without a recording are spoken first, by the voice of the ad, or by one that can belong to the person when that one cannot; everything is in one price. ' +
      'Use the same person for the whole ad. Somebody who does not exist must never claim to have bought, used or loved the product: let them explain, show and ask instead. On a timeline outside of an ad, use generate with avatar.',
    input: z.object({
      cardIds: z.array(id).min(1).max(40).optional().describe('Hooks and beats. Left out: all picked hooks and beats that have no picture yet.'),
      personId: id.optional().describe('The picture of the person. Left out, with no presenterId: whoever spoke last, or the newest person in the library.'),
      presenterId: z.string().max(200).optional().describe('Instead: somebody from get_presenters.'),
      ownVoice: z.boolean().default(false).describe('Only with presenterId: they speak with the voice that belongs to them, and not with the one of the ad.'),
      voiceId: z.string().max(200).optional().describe('Only with personId: the voice they speak with, from get_voices. Left out: the one they had before, or one that can belong to them.'),
      acting: z.string().max(1000).optional().describe('Only for a picture: how they talk and move.'),
      aspect: z.enum(SHAPES).default('9:16'),
      modelId: z.string().optional(),
    }),
    title: ({ cardIds }) => (cardIds?.length === 1 ? 'Having a line said on camera' : 'Having the lines said on camera'),
    async run({ cardIds, personId, presenterId, ownVoice, voiceId, acting = ACTING, aspect, modelId }, { signal, approve, how }) {
      const { ad, assets } = getProject();
      const speaker: Speaker | null = presenterId ? { kind: 'ready', id: presenterId } : personId ? { kind: 'picture', id: personId } : lastSpeaker(assets);
      if (!speaker) throw new ApiFailure('not_found', 'There is nobody yet who could say it.', 'Call make_person first, or choose somebody with get_presenters.', 404);
      if (speaker.kind === 'picture') pictureOf(speaker.id);
      const cards = cardsFor(cardIds);
      if (!cards.length) return 'Every hook and beat has a picture already. Name those that should be said on camera in cardIds.';
      const film = modelThat('avatar', speaker.kind === 'picture' ? filmsPictures : hasPeople, modelId);
      const able = modelsFor('voiceover').filter((m) => m.available && soundsReal(m));
      const voice = able.find((m) => m.id === ad.voice.model) ?? able[0] ?? null;
      const known = voice ? await api.voices(voice.provider, getProject().id).catch(() => []) : [];
      const theirs = voice && (speaker.kind === 'picture' ? voiceOf(assets[speaker.id]!, voice, known, assets, voiceId) : { id: voiceIn(voice), why: null });
      const saying: Saying = { speaker, film, voice, voiceId: theirs?.id ?? null, ownVoice, acting, aspect };
      const orders = cards.flatMap((card) => orderFor(card, saying, assets) ?? []);
      if (!orders.length) throw new ApiFailure('invalid', 'There is nothing to say on these cards, or nothing to say it with.', 'They need words, and a recording or a service that makes voices.', 422);
      const untrue = untrueIn(orders.map((o) => o.card), ad.platforms);
      if (untrue && !(speaker.kind === 'picture' && isSomebody(assets[speaker.id]!, assets))) throw new ApiFailure('invalid', `${untrue.where} says "${untrue.match}". ${untrue.why}`, `${untrue.fix} Change the words first.`, 422);
      if (speaker.kind === 'picture') asPerson(speaker.id, how);
      const films = await haveThemSay(orders, { signal, approve }, how);
      if (!films) return REFUSED;
      signal.throwIfAborted();
      const left = cards.filter((card) => !films.some((f) => f.card.id === card.id));
      return [
        ...films.map(({ card, made }) => `${card.name} (${card.id}): being filmed, job ${made.jobId}. It goes on its card when it is ready.`),
        ...left.map((card) => `${card.name} (${card.id}): ${card.vo.trim() ? 'did not start' : 'has no words'}.`),
        ...(theirs?.why === 'suits' ? [`The voice of the ad can hardly belong to them, so ${known.find((v) => v.id === theirs.id)?.name ?? theirs.id} speaks. Say so. Another one: voiceId.`] : []),
        'A film takes a few minutes. Use wait_for_media when you need it to go on.',
      ].join('\n');
    },
  }),
];

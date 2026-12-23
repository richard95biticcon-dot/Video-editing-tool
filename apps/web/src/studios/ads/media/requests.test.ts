import { emptyProduct, makeAsset, makeProject } from '@cutroom/core';
import { getShot } from '@cutroom/core/marketing';
import { expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/ads', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, matchMedia: () => ({ matches: false, addEventListener() {} }) });
});
vi.mock('../../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { factsOf } = await import('../craft/facts');
const { pictureRequest, videoRequest } = await import('./requests');

const front = makeAsset({ id: 'ast_front', kind: 'image', name: 'front.jpg', status: 'ready' });
const assets = { [front.id]: front };
const ad = { ...makeProject('Ad', 'ad').ad, product: { ...emptyProduct(), name: 'Halden bottle', callIt: 'the Halden bottle', imageAssetIds: [front.id] } };
const facts = factsOf(ad.product);
const card = (visual: string, shotId: string | null = 'customer-testimonial') => ({ name: 'The proof', visual, shotId, aspect: '9:16' });

it('never asks a model for a customer, but for the quiet shot under what one says', () => {
  for (const visual of [getShot('customer-testimonial')!.description, 'A customer in her kitchen tells the camera how it went.']) {
    for (const request of [pictureRequest(card(visual), ad, facts, assets), videoRequest(card(visual), ad, facts, assets, null)]) {
      expect(request.prompt).toMatch(/^The Halden bottle in the room .*nobody in frame\./);
      expect(`${request.name} ${request.prompt}`).not.toMatch(/customer|never generate/i);
    }
    // The real product stands in it.
    expect(pictureRequest(card(visual), ad, facts, assets)).toMatchObject({ capability: 'edit-image', inputs: { image: front.id } });
  }
});

it('asks for what is on every other card in its own words', () => {
  expect(pictureRequest(card('Rain on a window. ', 'place-wide'), ad, facts, assets)).toMatchObject({ capability: 'text-to-image', name: 'The proof: Rain on a window', prompt: expect.stringMatching(/^Rain on a window\. /) as string });
  expect(pictureRequest(card('Hands open the box.'), ad, facts, assets).prompt).toMatch(/^Hands open the box\. /);
});

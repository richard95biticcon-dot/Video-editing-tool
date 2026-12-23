import { makeAsset, makeProject, type Asset, type ModelInfo, type Project } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { hasAgreed, isSomebody, mayPerform, peopleShown, unasked, withAgreement } from './consent';
import { canCast, capabilityFor, castingPrompt, castingRequest, oneOfThem, peopleIn, wayFor, type Casting } from './request';

const image = (id: string, more: Partial<Asset> = {}) => makeAsset({ id, kind: 'image', name: `${id}.png`, width: 1000, height: 1000, status: 'ready', ...more });
const made = (id: string, from: string[], more: Partial<Asset> = {}) =>
  image(id, { role: 'talking-head', ai: { provider: 'fal', model: 'fal/edit', capability: 'edit-image', sourceAssetIds: from }, ...more });
const library = (...assets: Asset[]) => Object.fromEntries(assets.map((a) => [a.id, a]));
const agreed = { source: '', license: 'The person agreed to be shown with AI' };

describe('whoever is in a picture', () => {
  const [me, bottle] = [image('me', { role: 'talking-head' }), image('bottle', { role: 'product' })];

  it('exists when it is a photo, or was made from one', () => {
    const assets = library(me, bottle, made('invented', ['bottle']), made('meWithIt', ['me', 'bottle']), made('again', ['meWithIt', 'bottle']));
    expect(['me', 'invented', 'meWithIt', 'again'].map((id) => isSomebody(assets[id]!, assets))).toEqual([true, false, true, true]);
  });

  it('is asked once, and has then agreed to everything that is made from the photo', () => {
    const before = library(me, bottle, made('meWithIt', ['me', 'bottle']));
    expect(mayPerform(before.meWithIt!, before)).toBe(false);
    const after: Project['assets'] = { ...before, me: { ...me, rights: agreed } };
    expect(mayPerform(after.meWithIt!, after)).toBe(true);
    expect(mayPerform(made('invented', ['bottle']), after)).toBe(true);
  });

  it('is asked before anything makes them speak or shows them anew, but not for work on their photo', () => {
    const assets = library(me, bottle, made('invented', ['bottle']));
    const names = (capability: 'avatar' | 'edit-image' | 'image-to-video' | 'text-to-video' | 'remove-background', inputs: object) => unasked([{ capability, inputs }], assets).map((a) => a.id);
    expect(names('avatar', { image: 'me', audio: 'voice' })).toEqual(['me']);
    expect(names('edit-image', { image: 'me', references: ['bottle'] })).toEqual(['me']);
    expect(names('image-to-video', { image: 'me' })).toEqual(['me']);
    expect(names('text-to-video', { references: ['bottle', 'me'] })).toEqual(['me']);
    expect(names('remove-background', { image: 'me' })).toEqual([]);
    expect(names('avatar', { image: 'invented' })).toEqual([]);
    // Nobody can be seen on the product, unless it is meant to speak.
    expect(names('edit-image', { image: 'bottle' })).toEqual([]);
    expect(names('avatar', { image: 'bottle' })).toEqual(['bottle']);
    // The switch stays where it is once it is on.
    expect(peopleShown({ capability: 'avatar', inputs: { image: 'me' } }, { me: { ...me, rights: agreed } }).map((a) => a.id)).toEqual(['me']);
  });

  it('keeps what else is known about the rights', () => {
    const bought = image('stock', { rights: { source: 'Pexels', license: 'Free. No resale', url: 'https://example.com' } });
    const yes = withAgreement(bought, true)!;
    expect(yes).toEqual({ source: 'Pexels', url: 'https://example.com', license: 'Free. No resale. The person agreed to be shown with AI' });
    expect(hasAgreed({ rights: yes })).toBe(true);
    expect(withAgreement({ rights: withAgreement({ rights: yes }, true)! }, false)).toEqual(bought.rights);
    expect(withAgreement({ rights: agreed }, false)).toBeNull();
  });
});

describe('somebody in front of the camera', () => {
  const casting: Casting = { photo: null, looks: 'A man of 45 with glasses, a blue shirt.', products: ['bottle'], productName: 'Halden bottle', way: 'holds', place: 'On a sofa' };
  const model = (inputs: Partial<ModelInfo['inputs']>, params: string[] = ['aspect']) => ({ id: 'fal/edit', capability: 'edit-image', inputs: { required: ['image'], optional: [], ...inputs }, params: params.map((key) => ({ key })) }) as unknown as ModelInfo;

  it('is told apart from the product, which stays as it is', () => {
    const alone = castingPrompt(casting);
    expect(alone).toContain('A man of 45 with glasses, a blue shirt. An adult nobody knows from anywhere.');
    expect(alone).toContain('Halden bottle is the one in the picture. Keep its shape');
    expect(alone).toContain('holds Halden bottle up beside the face');
    const real = castingPrompt({ ...casting, photo: 'me', products: ['bottle', 'back'], way: 'wears' });
    expect(real).toContain('The person is the one in the first picture. Keep the face');
    expect(real).toContain('is the one in the other pictures');
    expect(real).toContain('It takes the place of what they wore there');
    expect(real).not.toContain('A man of 45');
    expect(castingPrompt({ ...casting, products: [] })).not.toMatch(/bottle|hands have five/);
  });

  it('has nothing to hold without a product', () => {
    expect(wayFor({ way: 'holds', products: [] }).id).toBe('talks');
    expect(capabilityFor({ photo: null, products: [] })).toBe('text-to-image');
    expect(capabilityFor(casting)).toBe('edit-image');
  });

  it('is only asked of models that take everything it is made from', () => {
    const [many, one, both] = [model({ optional: ['references'], maxReferences: 4 }), model({}), model({ required: ['image', 'references'], maxReferences: 3 })];
    const cases: Pick<Casting, 'photo' | 'products'>[] = [{ photo: null, products: ['a'] }, { photo: 'me', products: ['a'] }, { photo: 'me', products: [] }];
    expect(cases.map((c) => [many, one, both].map((m) => canCast(m, c)))).toEqual([[true, false, false], [true, false, true], [true, false, false]]);
  });

  it('sends the person first, and no more pictures than the model takes', () => {
    const assets = library(image('me', { name: 'Anna at home.jpg' }), image('bottle'), image('back'), image('box'));
    const request = castingRequest({ ...casting, photo: 'me', products: ['bottle', 'back', 'box'] }, model({ optional: ['references'], maxReferences: 2 }), '4:5', assets);
    expect(request).toMatchObject({ inputs: { image: 'me', references: ['bottle', 'back'] }, params: { aspect: '4:5' }, role: 'talking-head', name: 'Anna at home, holds it up' });
    expect(castingRequest(casting, model({}, []), '9:16', assets)).toMatchObject({ inputs: { image: 'bottle' }, name: 'Man of 45 with glasses, holds it up' });
    expect(castingRequest(casting, model({}, []), '9:16', assets)).not.toHaveProperty('params');
  });

  it('can look like those the ad is for, and is offered again', () => {
    const project = makeProject('Ad', 'ad');
    expect(oneOfThem(project)).toBeNull();
    project.ad.product.audiences = [{ ...project.ad.product.audiences[0]!, id: 'aud_1', name: 'New parents' }];
    expect(oneOfThem(project)![1]).toContain('New parents');
    const old = made('old', [], { createdAt: 1 });
    expect(peopleIn(library(old, made('new', [], { createdAt: 2 }), image('bottle'), made('gone', [], { status: 'error', createdAt: 3 }))).map((a) => a.id)).toEqual(['new', 'old']);
  });
});

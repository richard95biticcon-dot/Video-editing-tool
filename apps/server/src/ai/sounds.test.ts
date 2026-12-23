import type { FreeSound, ImportResult } from '@cutroom/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openLab, type Lab } from './testing';

let lab: Lab;
beforeAll(async () => {
  lab = await openLab({ keys: [] });
});
afterAll(() => lab?.close());

interface Found {
  items: FreeSound[];
  page: number;
  more: boolean;
}
const search = (query: string) => lab.api<Found>('GET', `/sounds?${query}`);
const asked = () => lab.sent(/GET \/openverse\/v1\/audio\/$/);

describe('free music and sounds', () => {
  it('are found without any key, and only those that may be used in ads and cut', async () => {
    const { items, more } = await search('q=calm&use=music');
    expect(more).toBe(true);
    expect(new Set(items.map((i) => i.license))).toEqual(new Set(['CC BY 3.0', 'CC0 1.0', 'Public domain']));
    expect(items.every((i) => i.credit === i.license.startsWith('CC BY'))).toBe(true);
    expect(items[0]).toMatchObject({ title: 'calm at dawn', author: 'Nia Roelofs', source: 'Jamendo', seconds: 24, genres: ['ambient'], pageUrl: expect.stringMatching(/^https:/) });
    // One of them says neither what it is called nor who made it.
    expect(items.find((i) => !i.author)).toMatchObject({ title: 'Sound from Jamendo' });
  });

  it('can be limited to those that ask for no name', async () => {
    const { items } = await search('q=calm&use=music&credit=none');
    expect(items.length).toBeGreaterThan(5);
    expect(items.some((i) => i.credit)).toBe(false);
  });

  it('are asked for once a day only, page by page', async () => {
    const before = asked();
    const first = await search('q=Door&use=sfx');
    await search('q=door&use=sfx');
    const second = await search('q=door&use=sfx&page=2');
    expect(asked() - before).toBe(2);
    expect(second.items.some((i) => first.items.some((f) => f.id === i.id))).toBe(false);
    expect(await search('q=door&use=sfx&page=13')).toMatchObject({ items: [], more: false });
    expect(await search('q=&use=sfx')).toMatchObject({ items: [] });
  });

  it('come into the project with their licence, whatever the window says about them', async () => {
    const { items } = await search('q=calm&use=music');
    const wanted = items.find((i) => i.credit)!;
    const { assets } = await lab.api<ImportResult>('POST', `/projects/${lab.projectId}/assets/sound`, { id: wanted.id, use: 'music', license: 'CC0 1.0', previewUrl: 'http://169.254.169.254/' });
    const asset = await lab.ready(assets[0]!.id);
    expect(asset).toMatchObject({ kind: 'audio', role: 'music', name: wanted.title, status: 'ready', hasAudio: true, rights: { source: 'Jamendo', author: wanted.author, license: 'CC BY 3.0', url: wanted.pageUrl } });
    expect(asset.duration).toBeCloseTo(wanted.seconds, 0);
    expect(asset.description).toBe(`Music by ${wanted.author} from Jamendo, CC BY 3.0. ambient.`);
  });

  it('are refused when they do not exist or the number is not one', async () => {
    await expect(lab.api('POST', `/projects/${lab.projectId}/assets/sound`, { id: '10000000-0000-4000-8000-000000000000', use: 'sfx' })).rejects.toMatchObject({ message: expect.stringContaining('could not find') });
    await expect(lab.api('POST', `/projects/${lab.projectId}/assets/sound`, { id: '../../admin', use: 'sfx' })).rejects.toMatchObject({ code: 'invalid' });
  });

  it('say so when the service is away, and are asked for again afterwards', async () => {
    const well = lab.mock.fail(/openverse/, 'busy', 9);
    await expect(search('q=rain&use=sfx')).rejects.toMatchObject({ message: 'The free sounds cannot be reached at the moment.', hint: expect.stringContaining('try again') });
    well();
    expect((await search('q=rain&use=sfx')).items.length).toBeGreaterThan(0);
  });
});

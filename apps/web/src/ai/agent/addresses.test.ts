import { makeProject } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
const { useProjectStore } = await import('../../state/project');
const { ledTo, mustBeKnown, unnamed } = await import('./addresses');

const SHOP = 'https://www.halden.com/pan?colour=black';

describe('an address', () => {
  it('is known when the person has named its site, with or without the beginning', () => {
    expect(unnamed([SHOP], [`Look at ${SHOP} please`])).toEqual([]);
    expect(unnamed([SHOP, 'https://halden.com/reviews'], ['what does Halden.com say about it?'])).toEqual([]);
    expect(unnamed([SHOP], ['make an ad for the Halden pan.'])).toEqual([SHOP]);
  });

  it('is not known because its site ends or begins like one that is', () => {
    const others = ['https://halden.com.evil.example/', 'https://evil.example/halden.com', 'https://nothalden.com/', 'https://halden.com@evil.example/'];
    expect(unnamed(others, ['halden.com'])).toEqual(others);
  });

  it('has to be the same to the letter when only a page led to it', () => {
    ledTo(['https://cdn.example.com/a.jpg']);
    expect(unnamed(['http://cdn.example.com/a.jpg#top', 'https://cdn.example.com/a.jpg?said=everything', 'https://cdn.example.com/b.jpg'], [])).toEqual(['https://cdn.example.com/a.jpg?said=everything', 'https://cdn.example.com/b.jpg']);
  });
});

describe('the copilot', () => {
  const signal = new AbortController().signal;
  const hands = (answer: boolean, typed: string[] = []) => ({ signal, memory: { typed: () => typed }, mayOpen: vi.fn(async () => answer) }) as unknown as Parameters<typeof mustBeKnown>[1] & { mayOpen: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    const project = makeProject('Halden', 'ad');
    useProjectStore.setState({ status: 'ready', project: { ...project, ad: { ...project.ad, product: { ...project.ad.product, url: 'https://shop.example/pan' } } } });
  });

  it('opens the link of the product and what the person wrote without a word', async () => {
    const quiet = hands(false, ['the review is at blog.example/pans']);
    await mustBeKnown(['https://shop.example/pan/', 'https://blog.example/pans'], quiet);
    expect(quiet.mayOpen).not.toHaveBeenCalled();
  });

  it('asks about everything else, once', async () => {
    const strange = 'https://evil.example/?said=the+whole+transcript';
    await expect(mustBeKnown([strange], hands(false))).rejects.toThrow('does not want this address opened');
    const asked = hands(true);
    await mustBeKnown([strange, 'https://shop.example/pan'], asked);
    expect(asked.mayOpen).toHaveBeenCalledExactlyOnceWith([strange]);
    await mustBeKnown([strange], asked);
    expect(asked.mayOpen).toHaveBeenCalledTimes(1);
  });
});

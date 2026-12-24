import { makeAsset, makeProject, timelineWords, type Transcript } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, {
    window: { addEventListener: () => undefined, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, location: { origin: 'http://127.0.0.1' } },
    document: { addEventListener: () => undefined, visibilityState: 'visible' }, localStorage: { getItem: () => null, setItem: () => undefined }, location: { pathname: '/', host: '127.0.0.1' },
  });
});
const kept = vi.hoisted(() => new Map<string, unknown>());
vi.mock('../../../lib/api', async (whole) => ({
  ...(await whole<object>()),
  api: {
    saveTranscript: (_: string, id: string, transcript: unknown) => (kept.set(id, transcript), Promise.resolve()),
    transcript: (_: string, id: string) => Promise.resolve(kept.get(id)),
    saveProject: () => new Promise(() => undefined),
  },
}));

const { saveFix, writeDown } = await import('./fixes');
const { getProject, getSequence, run, undo, useProjectStore } = await import('../../../state/project');
const { useApp } = await import('../../../state/app');

/** A word every 0.4 seconds; where the text has a dash, two seconds in which nothing was understood. */
function said(text: string): Transcript {
  let at = 0;
  return { assetId: 'talk', language: 'en', provider: 'test', words: text.split(' ').flatMap((word) => {
    if (word === '-') return (at += 2, []);
    const start = at;
    at += 0.4;
    return [{ text: word, start, end: start + 0.35 }];
  }) };
}
const words = () => timelineWords(getProject(), getSequence(), useProjectStore.getState().transcripts);
const script = () => words().map((w) => w.text).join(' ');
const captions = () => getSequence().tracks.filter((t) => t.role === 'captions').flatMap((t) => t.clips.flatMap((c) => c.caption!.words.map((w) => w.text))).join(' ');
const fix = (heard: string, text: string, everywhere = false) => {
  const all = words();
  const from = all.findIndex((_, i) => all.slice(i, i + heard.split(' ').length).map((w) => w.text).join(' ') === heard);
  saveFix(all, { from, to: from + heard.split(' ').length - 1 }, text, everywhere);
};
const settled = () => new Promise((resolve) => setTimeout(resolve, 20));
const message = () => useApp.getState().toasts.at(-1);

const open = (text: string) => {
  kept.clear();
  useApp.setState({ toasts: [] });
  const project = makeProject('Talk', 'edit');
  project.assets.talk = makeAsset({ id: 'talk', name: 'Talk.mov', kind: 'video', width: 1920, height: 1080, fps: 30, status: 'ready', hasAudio: true, hasTranscript: true, duration: 30 });
  useProjectStore.setState({ project, transcripts: { talk: said(text) }, history: { past: [], future: [], nextId: 1 } });
  run('add_clip', { assetId: 'talk', at: 0, from: 0, to: 30 });
};

describe('one place', () => {
  beforeEach(() => open('There we go. Holden said there it is, said Holden.'));

  it('is the only one that changes, unless somebody asks for the others', () => {
    fix('There', 'Two thirds');
    expect(script()).toBe('Two thirds we go. Holden said there it is, said Holden.');
    expect([getProject().brand.spellings, message()]).toEqual([[], undefined]);
  });

  it('can be put back after all of them were changed, and undo takes back all of them', () => {
    fix('Holden', 'Halden', true);
    expect(script()).toBe('There we go. Halden said there it is, said Halden.');
    expect(message()!.title).toBe('Written as "Halden" in 2 places.');
    fix('Halden.', 'Holden.');
    expect(script()).toBe('There we go. Halden said there it is, said Holden.');
    undo();
    undo();
    expect([script(), getProject().brand.spellings]).toEqual(['There we go. Holden said there it is, said Holden.', []]);
  });

  it('gets a longer name everywhere, once', () => {
    run('add_captions', {});
    fix('Holden', 'Tom Halden', true);
    expect(script()).toBe('There we go. Tom Halden said there it is, said Tom Halden.');
    expect(captions()).toBe(script());
  });
});

describe('words that nobody wrote down', () => {
  beforeEach(() => open('We open at five - and we bake all night.'));

  it('get times of their own where the recording has room for them, and captions', async () => {
    run('add_captions', {});
    fix('bake', 'baked');
    fix('five', 'five. Nobody sleeps');
    await settled();
    expect(script()).toBe('We open at five. Nobody sleeps and we baked all night.');
    const [nobody] = words().filter((w) => w.text === 'Nobody');
    expect(nobody!.start).toBeGreaterThan(1.5);
    expect(nobody!.end).toBeLessThan(3.6);
    expect(captions()).toBe(script());
    expect(message()).toMatchObject({ title: '2 words added where none were written down.', detail: 'They are on the captions as well.' });
  });

  it('are gone again with the button of the message, and undo still finds what was there before', async () => {
    run('add_captions', {});
    fix('bake', 'baked');
    fix('five', 'five nobody sleeps');
    await settled();
    message()!.action!.run();
    await settled();
    expect(script()).toBe('We open at five and we baked all night.');
    expect(captions()).toBe(script());
    undo();
    expect(script()).toBe('We open at five and we bake all night.');
  });

  it('are written down for the copilot by the number of the word before them', async () => {
    expect(await writeDown('talk', 3, 'Nobody sleeps', {})).toEqual({ from: 4, to: 5 });
    expect(script()).toBe('We open at five Nobody sleeps and we bake all night.');
    expect(await writeDown('talk', 0, 'really', {})).toBeNull();
  });

  it('go along with the word before where there is no time for them', async () => {
    fix('all', 'all summer long, all');
    await settled();
    expect(kept.size).toBe(0);
    expect(script()).toBe('We open at five and we bake all summer long, all night.');
  });

  it('have no room in a pause that was cut out', async () => {
    run('delete_ranges', { ranges: [{ start: 1.6, end: 3.55 }] });
    fix('five', 'five. Nobody sleeps');
    await settled();
    expect(kept.size).toBe(0);
    expect(script()).toBe('We open at five. Nobody sleeps and we bake all night.');
  });
});

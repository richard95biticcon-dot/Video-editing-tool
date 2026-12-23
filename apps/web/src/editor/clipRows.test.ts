import { DEFAULT_TEXT_STYLE, makeClip, makeProject, makeSequence, makeTrack, type Asset, type Clip } from '@cutroom/core';
import { describe, expect, it, vi } from 'vitest';
import { clipRows, findRows, nameOfClip, rowAt } from './clipRows';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' } });
});

const clip = (kind: Clip['kind'], id: string, start: number, more: Partial<Clip> = {}): Clip => makeClip(kind, { id, name: id, start, duration: 30, ...more });
const title = clip('text', 'title', 0, { text: { text: 'Stop *scrolling*\nnow', style: DEFAULT_TEXT_STYLE, width: 0.8 } });
const blurred = clip('video', 'kitchen', 0, { assetId: 'a', effects: [{ id: 'e', type: 'blur', enabled: true, params: {} }], speed: 2 });
const seq = makeSequence({ id: 's', tracks: [
  makeTrack('video', { id: 'v1', name: 'Main', clips: [blurred, clip('video', 'garden', 60, { enabled: false })] }),
  makeTrack('video', { id: 'v2', name: 'Titles', clips: [title] }),
  makeTrack('audio', { id: 'a1', name: 'Music', muted: true, clips: [clip('audio', 'song', 30)] }),
] });
const project = makeProject('Test', 'edit', { sequences: { s: seq }, activeSequenceId: 's', assets: { a: { id: 'a', name: 'IMG_2041.mov', kind: 'video' } as Asset } });
const rows = clipRows(project, seq);

describe('clips in words', () => {
  it('come in the order in which they play, the top track first', () => {
    expect(rows.map((r) => r.id)).toEqual(['title', 'kitchen', 'song', 'garden']);
  });

  it('are called what stands on them', () => {
    expect(nameOfClip(title)).toBe('Stop scrolling now');
    expect(rows[0]!.name).toBe('Stop scrolling now');
  });

  it('are found by their file, their track and what was done to them', () => {
    const ids = (query: string, shown: Parameters<typeof findRows>[2] = 'all') => findRows(rows, query, shown).map((r) => r.id);
    expect(ids('2041')).toEqual(['kitchen']);
    expect(ids('blur')).toEqual(['kitchen']);
    expect(ids('200%')).toEqual(['kitchen']);
    expect(ids('main')).toEqual(['kitchen', 'garden']);
    expect(ids('', 'sound')).toEqual(['song']);
    expect(ids('disabled')).toEqual(['garden']);
    expect(ids('scroll', 'footage')).toEqual([]);
  });

  it('are found by what stands on a scene', () => {
    const scene = makeSequence({ id: 'n', name: 'Name and role', scene: { id: 'name' }, tracks: [makeTrack('video', { id: 'nv', clips: [clip('text', 'Name', 0, { text: { text: 'Mira *Halden*', style: DEFAULT_TEXT_STYLE, width: 0.8 } })] })] });
    const film = makeSequence({ id: 'f', tracks: [makeTrack('video', { id: 'fv', name: 'Main', clips: [clip('sequence', 'tag', 0, { sequenceId: 'n' })] })] });
    const found = clipRows(makeProject('Test', 'edit', { sequences: { f: film, n: scene }, activeSequenceId: 'f' }), film);
    expect(findRows(found, 'mira', 'all').map((r) => r.name)).toEqual(['Name and role']);
  });

  it('are followed by the playhead', () => {
    expect([-1, 0, 29, 30, 59, 60, 900].map((frame) => rowAt(rows, frame))).toEqual([-1, 1, 1, 2, 2, 3, 3]);
    expect(rowAt([], 10)).toBe(-1);
  });

  it('say when nobody sees or hears them, also because of their track', () => {
    expect(rows.filter((r) => r.off).map((r) => r.id)).toEqual(['song', 'garden']);
  });
});

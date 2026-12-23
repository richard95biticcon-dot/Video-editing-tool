import { makeAsset, makeClip, makeProject } from '@cutroom/core';
import { expect, it, vi } from 'vitest';

vi.hoisted(() => {
  // Just enough of a browser for the parts that listen to the window when they are loaded.
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/', search: '' }, history: { pushState() {}, replaceState() {} } });
});

const { slowestOf } = await import('./clips');

it('offers slow motion down to where a film still has a picture of its own for each one of the video', () => {
  const film = (fps: number) => makeAsset({ id: `film${fps}`, kind: 'video', name: 'film.mov', duration: 10, fps });
  const project = { ...makeProject('Test', 'edit'), assets: Object.fromEntries([240, 59.94, 100, 30].map((fps) => [`film${fps}`, film(fps)])) };
  const slowest = (id: string, fps = 30, kind: 'video' | 'audio' = 'video') => slowestOf(makeClip(kind, { id: 'clp', start: 0, duration: 30, assetId: id }), project, fps);
  expect([slowest('film240'), slowest('film59.94'), slowest('film100'), slowest('film240', 24)]).toEqual([0.125, 0.5, 0.3, 0.1]);
  expect([slowest('film30'), slowest('film59.94', 60), slowest('film240', 30, 'audio'), slowest('gone')]).toEqual([null, null, null, null]);
});

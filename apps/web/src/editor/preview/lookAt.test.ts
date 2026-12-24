import { areaFor, makeProject, makeSequence } from '@cutroom/core';
import { expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/p/x/edit', search: '' }, history: {}, localStorage: { getItem: () => null, setItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { lookAsSet, lookAt, seenAs, useLookAt } = await import('./lookAt');
const { useView } = await import('../../state/view');

const project = makeProject('Podcast', 'clip');
const seq = makeSequence({ id: 'seq_1', name: 'Clip', width: 1080, height: 1920, fps: 30 });
const covered = (one = seq) => areaFor(project, seenAs(one, useLookAt.getState()));

it('shows another app, or the video as an ad, without a change of the timeline', () => {
  const everywhere = covered()!;
  expect(seenAs(seq, {})).toEqual(seq);
  lookAt({ placement: 'yt-shorts' });
  expect(useView.getState().safeZones).toBe(true);
  expect(covered()!.placements.map((p) => p.id)).toEqual(['yt-shorts']);
  expect(covered()!.bottom).toBeLessThanOrEqual(everywhere.bottom);
  lookAt({ runsAs: 'ad' });
  // Both together: this app, and what it covers of an ad.
  expect(covered()!.placements).toHaveLength(1);
  lookAsSet();
  expect(covered()).toEqual(everywhere);
});

it('goes by what is set until somebody looks elsewhere, also back at everything', () => {
  const only = { ...seq, placement: 'yt-shorts' };
  expect(covered(only)!.placements).toHaveLength(1);
  lookAt({ placement: 'all' });
  expect(covered(only)!.placements.length).toBeGreaterThan(1);
  expect(only.placement).toBe('yt-shorts');
  lookAsSet();
});

it('shows one app alone, also of a video that keeps clear of another', () => {
  const also = { ...seq, clearOf: ['meta'] };
  expect(covered(also)!.placements.length).toBeGreaterThan(covered()!.placements.length);
  lookAt({ placement: 'yt-shorts' });
  expect(covered(also)!.placements.map((p) => p.id)).toEqual(['yt-shorts']);
  lookAt({ placement: 'all' });
  expect(covered(also)!.bottom).toBeGreaterThan(covered()!.bottom);
  lookAsSet();
});

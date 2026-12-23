import { makeAsset, makeProject, runCommand } from '@cutroom/core';
import type { Player } from '@cutroom/engine';
import { expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { getProject, run, useProjectStore } = await import('./project');
const { attachPlayer, currentFrame, seek } = await import('./transport');

it('comes back to where each timeline was left', () => {
  const { project } = runCommand(makeProject('Test', 'edit'), 'add_assets', { assets: [makeAsset({ id: 'ast_wide', kind: 'video', name: 'wide.mp4', duration: 60 })] });
  useProjectStore.setState({ status: 'ready', project, history: { past: [], future: [], nextId: 1 }, selection: [], transcripts: {} });
  const shown: number[] = [];
  attachPlayer({ load() {}, setFilms() {}, seek: (frame: number) => shown.push(frame), setVolume() {}, on: () => () => {} } as unknown as Player);
  run('add_clip', { assetId: 'ast_wide', at: 0 });
  const film = getProject().activeSequenceId;
  seek(300);
  const { sequenceId } = run('add_ready_scene', { scene: 'name', at: 2 })!.output;
  run('activate_sequence', { sequenceId });
  expect(currentFrame()).toBe(0);
  seek(20);
  run('activate_sequence', { sequenceId: film });
  expect(currentFrame()).toBe(300);
  run('activate_sequence', { sequenceId });
  expect(currentFrame()).toBe(20);
  expect(shown).toEqual([0, 300, 0, 20, 300, 20]);
});

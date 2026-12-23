import { makeAsset, makeProject, runCommand } from '@cutroom/core';
import type { Player } from '@cutroom/engine';
import { expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/', search: '' }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { getProject, run, useProjectStore } = await import('./project');
const { attachPlayer, clipUnderPlayhead, currentFrame, seek } = await import('./transport');

function start(): void {
  const assets = [makeAsset({ id: 'ast_wide', kind: 'video', name: 'wide.mp4', duration: 60 }), makeAsset({ id: 'ast_logo', kind: 'image', name: 'logo.png', width: 200, height: 200, hasAlpha: true })];
  const { project } = runCommand(makeProject('Test', 'edit'), 'add_assets', { assets });
  useProjectStore.setState({ status: 'ready', project, history: { past: [], future: [], nextId: 1 }, selection: [], transcripts: {} });
}

it('means the shot at the playhead, not the title, the logo or the layer over it', () => {
  start();
  const shot = run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 10 })!.output.clipId;
  const title = run('add_text', { text: 'Hello', at: 0, duration: 12 })!.output.clipId;
  run('add_clip', { assetId: 'ast_logo', at: 0, duration: 4, role: 'overlay' });
  run('add_adjustment', { at: 0, duration: 10 });
  seek(30);
  expect(clipUnderPlayhead()!.id).toBe(shot);
  expect(clipUnderPlayhead((c) => !!c.text)!.id).toBe(title);
  const over = run('add_clip', { assetId: 'ast_wide', at: 0, from: 20, to: 24, role: 'broll' })!.output.clipId;
  expect(clipUnderPlayhead()!.id).toBe(over);
  seek(330);
  expect(clipUnderPlayhead()!.id, 'nothing lies under the title here').toBe(title);
});

it('comes back to where each timeline was left', () => {
  start();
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

import { makeAsset, makeProject, runCommand, type Asset, type Project } from '@cutroom/core';
import { expect, it } from 'vitest';
import { soundToCome } from './soundToCome';

const film = (id: string, fields: Partial<Asset>): Asset => makeAsset({ id, kind: 'video', name: `${id}.mp4`, duration: 10, width: 1920, height: 1080, fps: 30, hasAudio: true, status: 'processing', ...fields });
function timeline(...assets: Asset[]): Project {
  let project: Project = { ...makeProject('Trial', 'edit'), assets: Object.fromEntries(assets.map((a) => [a.id, a])) };
  for (const { id } of assets) project = runCommand(project, 'add_clip', { assetId: id, mode: 'append' }).project;
  return project;
}

it('names the film under the playhead whose sound is still being taken out', () => {
  const project = timeline(film('ast_a', { status: 'ready', files: { audio: 'audio.wav' } }), film('ast_b', {}), film('ast_c', { files: { audio: 'audio.wav' } }));
  expect([0, 299, 300, 599, 600, 900].map((frame) => soundToCome(project, frame)?.id ?? null)).toEqual([null, null, 'ast_b', 'ast_b', null, null]);
});

it('says nothing about sound that nobody would hear', () => {
  const project = timeline(film('ast_a', {}), film('ast_b', { hasAudio: false }));
  const [first] = project.sequences[project.activeSequenceId]!.tracks.find((t) => t.role === 'main')!.clips;
  const muted = runCommand(project, 'set_audio', { clipIds: [first!.id], muted: true }).project;
  expect([soundToCome(project, 10)?.id, soundToCome(muted, 10), soundToCome(project, 310)]).toEqual(['ast_a', null, null]);
});

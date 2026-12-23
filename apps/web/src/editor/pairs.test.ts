import { allClips, findClip, makeAsset, makeProject, runCommand, type CommandInput, type CommandName, type Project } from '@cutroom/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { meant, pickedWith } from './pairs';

let project: Project;
const run = <N extends CommandName>(name: N, input: CommandInput<N>) => {
  const result = runCommand(project, name, input);
  ({ project } = result);
  return result.output as { clipId: string; newClipIds: string[] };
};
const seq = () => project.sequences[project.activeSequenceId]!;
const clip = (id: string) => findClip(seq(), id)!.clip;
const soundOf = (id: string) => allClips(seq()).find(({ clip: c }) => c.kind === 'audio' && c.linkId === clip(id).linkId)!.clip.id;
/** The clips that are meant, and those in which each of them is heard. */
const seen = (ids: string[], apart = false) => {
  const { clips, heard } = meant(project, ids, apart);
  return { clips: clips.map((c) => c.id), heard: heard.map((list) => list.map((c) => c.id)) };
};

let [shot, sound, whole, still] = ['', '', '', ''];
/** A shot with its sound beside it, one that is heard itself, and a picture. */
beforeEach(() => {
  const film = (id: string, kind: 'video' | 'image' | 'audio', duration: number) => makeAsset({ id, kind, name: id, duration, width: 1920, height: 1080, fps: 30, hasAudio: kind !== 'image' });
  project = makeProject('Test', 'edit', { assets: { ast_talk: film('ast_talk', 'video', 60), ast_still: film('ast_still', 'image', 0), ast_voice: film('ast_voice', 'audio', 20) } });
  [shot, whole] = [10, 20].map((from) => run('add_clip', { assetId: 'ast_talk', from, to: from + 4 }).clipId) as [string, string];
  still = run('add_clip', { assetId: 'ast_still', duration: 2, mode: 'append' }).clipId;
  run('detach_audio', { clipId: shot });
  sound = soundOf(shot);
});

describe('what a selection means', () => {
  it('counts a shot and its sound as one, whichever of them was clicked', () => {
    const one = { clips: [shot], heard: [[sound]] };
    expect(seen([shot, sound])).toEqual(one);
    expect(seen([sound, shot])).toEqual(one);
    expect(seen([shot])).toEqual(one);
  });

  it('knows what is heard itself, and what cannot be heard at all', () => {
    expect(seen([whole, still, shot, sound])).toEqual({ clips: [whole, still, shot], heard: [[whole], [], [sound]] });
  });

  it('means exactly what was picked with Alt', () => {
    expect(seen([sound], true)).toEqual({ clips: [sound], heard: [[sound]] });
    // Its own sound has been switched off, so there is something to switch on again.
    expect(seen([shot], true)).toEqual({ clips: [shot], heard: [[shot]] });
    expect(seen([shot, sound], true)).toEqual({ clips: [shot], heard: [[sound]] });
  });

  it('does not take a voice for the sound of a shot only because they are linked', () => {
    const voice = run('add_clip', { assetId: 'ast_voice', at: 0 }).clipId;
    run('link_clips', { clipIds: [whole, voice], action: 'link' });
    expect(seen([whole, voice])).toEqual({ clips: [whole, voice], heard: [[whole], [voice]] });
  });
});

describe('what a click selects', () => {
  it('is the shot together with its sound', () => {
    for (const id of [shot, sound]) {
      const { ids, apart } = pickedWith(project, clip(id));
      expect([new Set(ids), apart]).toEqual([new Set([shot, sound]), false]);
    }
    expect(pickedWith(project, clip(whole))).toEqual({ ids: [whole], apart: false });
  });

  it('is one part of a sound that was cut up, and all of the shot when the picture is clicked', () => {
    const [second] = run('split_clip', { at: 1, clipIds: [sound], alone: true }).newClipIds;
    expect(pickedWith(project, clip(second!))).toEqual({ ids: [second], apart: true });
    expect(new Set(pickedWith(project, clip(shot)).ids)).toEqual(new Set([shot, sound, second]));
    expect(seen([shot, sound, second!])).toEqual({ clips: [shot], heard: [[sound, second]] });
  });

  it('is the whole group for whatever was grouped', () => {
    run('split_clip', { at: 1, clipIds: [sound], alone: true });
    run('link_clips', { clipIds: [sound, still], action: 'group' });
    expect(pickedWith(project, clip(sound))).toMatchObject({ apart: false });
    expect(pickedWith(project, clip(sound)).ids).toContain(still);
  });
});

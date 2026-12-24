import { allClips, findClip, makeAsset, makeProject, runCommand, type CommandInput, type CommandName, type Project } from '@cutroom/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { alongside, meant, oneOfEach, pickedWith, toCopy, withOwn } from './pairs';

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

describe('a recorder beside the cameras', () => {
  it('is the sound of every shot it is linked to', () => {
    run('cut_cameras', {
      recordings: [{ assetId: 'ast_talk', at: 0 }, { assetId: 'ast_voice', at: 0 }], shots: [{ assetId: 'ast_talk', start: 0, end: 4 }, { assetId: 'ast_talk', start: 6, end: 9 }], sounds: ['ast_voice'],
    });
    const [shots, sounds] = ['main', 'voice'].map((role) => seq().tracks.find((t) => t.role === role)!.clips.map((c) => c.id)) as [string[], string[]];
    expect(seen([shots[0]!, sounds[0]!])).toEqual({ clips: [shots[0]], heard: [[sounds[0]]] });
    expect(seen(shots)).toEqual({ clips: shots, heard: sounds.map((id) => [id]) });
    expect(pickedWith(project, clip(sounds[1]!))).toEqual({ ids: expect.arrayContaining([shots[1], sounds[1]]), apart: false });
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

describe('shots that share the frame', () => {
  /** The sound of the first one lies beside it, the other is heard itself. */
  const share = () => run('split_screen', { clipIds: [shot, whole], layout: 'stack', heard: [shot, whole] });

  it('are things of their own for a click, each with its own sound', () => {
    share();
    expect(clip(shot).linkId).toBe(clip(whole).linkId);
    expect(new Set(pickedWith(project, clip(shot)).ids)).toEqual(new Set([shot, sound]));
    expect(pickedWith(project, clip(whole))).toEqual({ ids: [whole], apart: false });
    expect(seen([shot, whole])).toEqual({ clips: [shot, whole], heard: [[sound], [whole]] });
    // A group is moved and selected as one, whatever is in it.
    run('link_clips', { clipIds: [shot, whole], action: 'group' });
    expect(new Set(pickedWith(project, clip(whole)).ids)).toEqual(new Set([shot, sound, whole]));
  });

  it('go along when one of them is moved, and are not copied with it', () => {
    share();
    expect(alongside(seq(), [whole])).toEqual([shot]);
    expect(alongside(seq(), [shot, whole])).toEqual([]);
    expect(alongside(seq(), [still])).toEqual([]);
    expect(withOwn(project, seq(), [shot])).toEqual(new Set([shot, sound]));
    expect(withOwn(project, seq(), [shot, whole])).toEqual(new Set([shot, sound, whole]));
    expect(toCopy(project, seq(), [whole])).toEqual({ clipIds: [whole], alone: true });
    expect(toCopy(project, seq(), [shot, whole])).toEqual({ clipIds: [shot, whole] });
  });

  it('are counted one by one, and a shot with its sound once', () => {
    expect(oneOfEach(project, [clip(shot), clip(sound), clip(whole)]).map((c) => c.id)).toEqual([shot, whole]);
    share();
    expect(oneOfEach(project, [clip(sound), clip(shot), clip(whole), clip(still)]).map((c) => c.id)).toEqual([sound, whole, still]);
  });
});

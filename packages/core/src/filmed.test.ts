import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { spokenSeconds } from './filmed';
import type { Transcript } from './types';

const heard = (assetId: string, line: string, from: number): Transcript => ({ assetId, language: 'en', words: line.split(' ').map((text, i) => ({ text, start: from + i * 0.4, end: from + i * 0.4 + 0.3 })) }) as unknown as Transcript;

/** An ad with a hook and three beats. The hook and the second beat were filmed with their sound. */
function session() {
  const e = new Editor({ transcripts: { ast_wide: heard('ast_wide', 'this pan never sticks', 12.2), ast_tall: heard('ast_tall', 'you scrub it every night', 1.3) } });
  const beat = (role: string, vo: string, fields: object = {}) => ({ role, name: role, vo, overlay: '', visual: '', seconds: 3, source: 'footage', ...fields });
  const { scriptId, beats } = e.run<{ scriptId: string; beats: { id: string }[] }>('add_script', { title: 'A', beats: [beat('hook', 'The first line.'), beat('problem', 'You scrub it every night.'), beat('demo', 'It slides.', { assetId: 'ast_wide' }), beat('cta', 'Look.', { source: 'text' })] });
  const { hooks } = e.run<{ hooks: { id: string }[] }>('add_hooks', { hooks: [{ verbal: 'This pan never sticks.' }, { verbal: 'Stop scrubbing.' }] });
  const film = (beatId: string, input: object) => e.run('set_beat', { scriptId, beatId, ...input });
  film(beats[1]!.id, { assetId: 'ast_tall', voAssetId: 'ast_tall', sourceIn: 1, sourceOut: 3.4 });
  e.run('set_hook', { hookId: hooks[0]!.id, assetId: 'ast_wide', voAssetId: 'ast_wide', sourceIn: 12, sourceOut: 14 });
  const build = (hook = 0) => {
    const { sequences } = e.run<{ sequences: { sequenceId: string; seconds: number }[] }>('build_ads', { scriptIds: [scriptId], hookIds: [hooks[hook]!.id], aspects: ['9:16'] });
    e.run('activate_sequence', { sequenceId: sequences[0]!.sequenceId });
    return sequences[0]!;
  };
  return { e, scriptId, beats, hooks, film, build, idea: () => e.project.ad.scripts[0]!.beats[1]! };
}

describe('a line that was filmed with its sound', () => {
  it('is heard in the ad, at its own speed and for as long as it takes', () => {
    const { e, build } = session();
    build();
    const [hook, problem, demo] = e.track('main').clips;
    expect(hook).toMatchObject({ assetId: 'ast_wide', sourceIn: 12, speed: 1, duration: 63, audio: { muted: false } });
    expect(problem).toMatchObject({ assetId: 'ast_tall', sourceIn: 1, speed: 1, duration: 75, audio: { muted: false } });
    expect(e.track('voice').clips).toEqual([]);
    expect(demo!.start).toBe(138);
  });

  it('gets captions from what was said, and the lines nobody has spoken yet from the script', () => {
    const { e, build } = session();
    build();
    const captions = e.track('captions').clips.map((c) => ({ start: c.start, text: c.caption!.words.map((w) => w.text).join(' ') }));
    const said = captions.map((c) => c.text).join(' ');
    expect(said).toContain('this pan never sticks');
    expect(said).toContain('you scrub it every night');
    expect(said).toContain('slides');
    // "this" is said 0.2 seconds into the shot.
    expect(captions[0]!.start).toBeGreaterThanOrEqual(5);
    expect(captions[0]!.start).toBeLessThanOrEqual(7);
  });

  it('is not heard under a hook that only borrows its picture', () => {
    const { e, film, beats, build } = session();
    film(beats[0]!.id, { assetId: 'ast_wide', voAssetId: 'ast_wide', sourceIn: 30, sourceOut: 32 });
    build(1);
    expect(e.track('main').clips[0]).toMatchObject({ assetId: 'ast_wide', sourceIn: 30, audio: { muted: true } });
  });

  it('stays when the script is corrected, and goes with its shot', () => {
    const { film, beats, idea } = session();
    film(beats[1]!.id, { vo: 'You scrub it each night.' });
    expect(idea()).toMatchObject({ assetId: 'ast_tall', voAssetId: 'ast_tall', sourceOut: 3.4 });
    film(beats[1]!.id, { assetId: 'ast_wide', sourceIn: 4 });
    expect(idea()).toMatchObject({ assetId: 'ast_wide', voAssetId: null });
    expect(idea().sourceOut).toBeUndefined();
  });

  it('leaves a recorded voice alone when only the picture changes, and drops it with its words', () => {
    const { film, beats, idea } = session();
    film(beats[1]!.id, { voAssetId: 'ast_voice' });
    film(beats[1]!.id, { assetId: 'ast_still' });
    expect(idea().voAssetId).toBe('ast_voice');
    film(beats[1]!.id, { vo: 'Another line.' });
    expect(idea().voAssetId).toBeNull();
  });
});

describe('spokenSeconds', () => {
  it('ends after the line, but never after the file', () => {
    expect(spokenSeconds({ sourceIn: 1, sourceOut: 3 }, { duration: 10 }, 0.1, 0.5)).toBeCloseTo(2.1);
    expect(spokenSeconds({ sourceIn: 1, sourceOut: 3 }, { duration: 3.05 }, 0.6, 0.5)).toBeCloseTo(2.05);
    expect(spokenSeconds({ sourceIn: 1 }, { duration: 4 }, 0.6, 0.5)).toBeCloseTo(3);
    expect(spokenSeconds({ sourceIn: 1, sourceOut: 1.2 }, { duration: 10 }, 0.1, 1.8)).toBeCloseTo(1.8);
  });
});

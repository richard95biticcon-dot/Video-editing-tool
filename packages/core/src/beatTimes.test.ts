import { describe, expect, it } from 'vitest';
import { beatTimes, totalSeconds } from './beatTimes';
import { runCommand } from './commands';
import { makeAsset, makeProject } from './defaults';
import { describeProduct } from './describe';
import type { Asset, Project } from './types';

const voice = (id: string, duration: number): Asset => makeAsset({ id, kind: 'audio', name: `${id}.mp3`, duration, hasAudio: true });

function sample(): { project: Project; scriptId: string; hookIds: string[] } {
  let project: Project = { ...makeProject('Pan', 'ad'), assets: { ast_a: voice('ast_a', 6.4), ast_b: voice('ast_b', 2) } };
  const step = (name: string, input: unknown) => {
    const result = runCommand(project, name, input);
    project = result.project;
    return result.output as Record<string, unknown>;
  };
  const beat = (role: string, vo: string, seconds: number) => ({ role, name: role, vo, overlay: '', visual: '', seconds, source: 'text' });
  const { scriptId, beats } = step('add_script', { title: 'A', beats: [beat('hook', 'Short one.', 2), beat('problem', 'It sticks.', 3), beat('demo', 'It slides.', 4), beat('cta', 'Look.', 1)] }) as { scriptId: string; beats: { id: string }[] };
  step('set_beat', { scriptId, beatId: beats[1]!.id, voAssetId: 'ast_a' });
  step('set_beat', { scriptId, beatId: beats[3]!.id, voAssetId: 'ast_b' });
  const { hooks } = step('add_hooks', { hooks: [{ verbal: 'Before you buy another pan, look at the bottom of the one you own and tell me what you see there.', onScreen: '', visual: '' }, { verbal: 'Stop.', onScreen: '', visual: '' }] }) as { hooks: { id: string }[] };
  return { project, scriptId, hookIds: hooks.map((h) => h.id) };
}

describe('beatTimes', () => {
  it('gives the same lengths as the finished ads', () => {
    const { project, scriptId, hookIds } = sample();
    const built = runCommand(project, 'build_ads', { scriptIds: [scriptId], hookIds, aspects: ['9:16'] }).output as { sequences: { seconds: number }[] };
    const script = project.ad.scripts[0]!;
    const planned = hookIds.map((id) => totalSeconds(beatTimes(project.ad, project.assets, script, project.ad.hooks.find((h) => h.id === id)!)));
    built.sequences.forEach((s, i) => expect(planned[i]).toBeCloseTo(s.seconds, 0));
    expect(planned[0]).toBeGreaterThan(planned[1]!);
  });

  it('gives the same lengths when lines were filmed with their sound', () => {
    const { project: before, scriptId, hookIds } = sample();
    const film: Asset = { ...voice('ast_film', 9), kind: 'video', hasVideo: true, width: 1080, height: 1920 };
    let project: Project = { ...before, assets: { ...before.assets, ast_film: film } };
    const beats = project.ad.scripts[0]!.beats;
    const take = (sourceIn: number, sourceOut: number) => ({ assetId: 'ast_film', voAssetId: 'ast_film', sourceIn, sourceOut });
    for (const [name, input] of [['set_hook', { hookId: hookIds[0], ...take(0.4, 5.2) }], ['set_beat', { scriptId, beatId: beats[1]!.id, ...take(1, 2.6) }], ['set_beat', { scriptId, beatId: beats[3]!.id, ...take(7, 8.9) }]] as const) project = runCommand(project, name, input).project;
    const built = runCommand(project, 'build_ads', { scriptIds: [scriptId], hookIds: [hookIds[0]], aspects: ['9:16'] }).output as { sequences: { seconds: number }[] };
    const times = beatTimes(project.ad, project.assets, project.ad.scripts[0]!, project.ad.hooks.find((h) => h.id === hookIds[0])!);
    expect(totalSeconds(times)).toBeCloseTo(built.sequences[0]!.seconds, 1);
    expect(times.map((t) => Number(t.seconds.toFixed(2)))).toEqual([4.9, 1.7, 4, 2]);
  });

  it('starts every beat where the one before it ends', () => {
    const { project } = sample();
    const times = beatTimes(project.ad, project.assets, project.ad.scripts[0]!, null);
    expect(times.map((t) => t.start)).toEqual([0, 2, 8.5, 12.5]);
    expect(times[1]!.voAssetId).toBe('ast_a');
    expect(times.map((t) => t.recorded)).toEqual([false, true, false, true]);
  });

  it('is what the copilot reads and gets back, whatever was planned for a recorded line', () => {
    const { project, scriptId } = sample();
    const [, problem] = project.ad.scripts[0]!.beats;
    expect(problem!.seconds).toBe(3);
    expect(describeProduct(project)).toMatch(/problem 6\.5s as recorded/);
    expect(describeProduct(project)).toMatch(/cta 2\.6s as recorded .+ button "Shop now" \(chosen for it\)/);
    const { output } = runCommand(project, 'set_beat', { scriptId, beatId: problem!.id, seconds: 12 });
    expect(output).toMatchObject({ seconds: 15.1, note: expect.stringContaining('6.5 s') });
  });
});

import { makeAsset, makeProject, runCommand, type Project } from '@cutroom/core';
import { expect, it } from 'vitest';
import { adOf, dueFor } from './due';

/** Two hooks of one script in one shape, all of it built. */
function built() {
  let project: Project = { ...makeProject('Test', 'ad'), assets: { ast_film: makeAsset({ id: 'ast_film', kind: 'video', name: 'film.mp4', duration: 20, width: 1080, height: 1920, fps: 30 }) } };
  let now = 1000;
  const run = (name: string, input: unknown) => {
    const result = runCommand(project, name, input, { now: (now += 1000) });
    ({ project } = result);
    return result.output as never;
  };
  const script = (run('add_script', { title: 'PAS', beats: [{ role: 'hook', vo: 'Stop.' }, { role: 'cta', overlay: 'Shop now', assetId: 'ast_film' }] }) as { scriptId: string; beats: { id: string }[] });
  const hookIds = (run('add_hooks', { hooks: [{ verbal: 'A' }, { verbal: 'B' }] }) as { hooks: { id: string }[] }).hooks.map((h) => h.id);
  const plan = { scriptIds: [script.scriptId], hookIds, aspects: ['9:16'] };
  const ids = (run('build_ads', plan) as { sequences: { sequenceId: string }[] }).sequences.map((s) => s.sequenceId) as [string, string];
  return { run, plan, ids, script, due: (more = {}) => dueFor(project, { ...plan, ...more }), project: () => project, change: (fn: (p: Project) => Project) => { project = fn(project); } };
}

it('makes only what is not there yet, and brings up to date what is old', () => {
  const { run, ids, plan, due } = built();
  expect(due()).toEqual({ make: [], renew: [], kept: [] });
  expect(due({ aspects: ['9:16', '4:5'] }).make).toEqual(plan.hookIds.map((hookId) => ({ scriptId: plan.scriptIds[0], hookId, aspect: '4:5' })));
  run('set_hook', { hookId: plan.hookIds[1], onScreen: 'New' });
  expect(due()).toEqual({ make: [], renew: [ids[1]], kept: [] });
  run('set_ad_settings', { captionPreset: 'clean' });
  expect(due().renew).toEqual(ids);
});

it('leaves an ad alone that somebody has worked on, and one of which nobody knows', () => {
  const { run, ids, plan, due, project, change } = built();
  run('activate_sequence', { sequenceId: ids[0] });
  run('add_text', { text: 'Mine', at: 1 });
  // It has everything there is, so there is nothing to say about it.
  expect(due().kept).toEqual([]);
  run('set_ad_settings', { captionPreset: 'clean' });
  expect(due()).toMatchObject({ make: [], renew: [ids[1]], kept: [{ sequenceId: ids[0], known: true }] });
  change((p) => ({ ...p, sequences: { ...p.sequences, [ids[1]]: { ...p.sequences[ids[1]]!, built: undefined! } } }));
  expect(due().kept).toMatchObject([{ known: true }, { sequenceId: ids[1], known: false }]);
  expect(adOf(project(), { scriptId: plan.scriptIds[0]!, hookId: plan.hookIds[1]!, aspect: '9:16' })?.id).toBe(ids[1]);
});

it('puts a new one beside an ad that has results, and does not take a copy for the ad', () => {
  const { run, ids, plan, due, project, change } = built();
  run('duplicate_sequence', { sequenceId: ids[0], name: 'A shorter one' });
  const wanted = { scriptId: plan.scriptIds[0]!, hookId: plan.hookIds[0]!, aspect: '9:16' };
  expect(adOf(project(), wanted)?.id).toBe(ids[0]);
  change((p) => ({ ...p, ad: { ...p.ad, results: { source: '', readAt: 1, rows: [{ name: 'x', sequenceId: ids[0] } as never] } } }));
  run('set_ad_settings', { captionPreset: 'clean' });
  expect(due()).toEqual({ make: [wanted], renew: [ids[1]], kept: [] });
  const [again] = (run('build_ads', { ...plan, hookIds: [plan.hookIds[0]] }) as { sequences: { sequenceId: string }[] }).sequences;
  expect(adOf(project(), wanted)?.id).toBe(again!.sequenceId);
  expect(due().make).toEqual([]);
});

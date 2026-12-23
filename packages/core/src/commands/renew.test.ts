import { describe, expect, it } from 'vitest';
import { changesIn, holdsWork } from '../built';
import { undo } from '../history';
import { clipEnd } from '../timeline';
import { Editor } from './testing';

const words = 'This serum works in two weeks.'.split(' ').map((text, i) => ({ text, start: i * 0.45, end: i * 0.45 + 0.4 }));
/** The same line, said half as fast again. */
const slowly = words.map((w) => ({ ...w, start: w.start * 1.5, end: w.end * 1.5 }));

/** Two hooks of one script, both 9:16. */
function ads() {
  const e = new Editor({ transcripts: { ast_voice: { assetId: 'ast_voice', language: 'en', provider: 'test', words }, ast_slow: { assetId: 'ast_slow', language: 'en', provider: 'test', words: slowly } } });
  e.run('add_assets', { assets: [{ ...e.project.assets.ast_voice!, id: 'ast_slow', name: 'slow', duration: 9 }] });
  e.run('set_product', { name: 'Serum', imageAssetIds: ['ast_still'] });
  e.run('set_ad_settings', { musicAssetId: 'ast_music' });
  const script = e.run<{ scriptId: string; beats: { id: string }[] }>('add_script', { title: 'PAS', beats: [
    { role: 'hook', vo: 'Stop.', overlay: 'Dull skin?', seconds: 2, assetId: 'ast_tall' },
    { role: 'demo', vo: 'This is what it does for you.', overlay: 'Two drops', seconds: 6, assetId: 'ast_tall' },
    { role: 'cta', overlay: 'Two bottles for one', seconds: 3 },
  ] });
  const [, demo, last] = script.beats.map((b) => b.id) as [string, string, string];
  e.run('set_beat', { scriptId: script.scriptId, beatId: demo, voAssetId: 'ast_voice' });
  const hooks = e.run<{ hooks: { id: string }[] }>('add_hooks', { hooks: [{ verbal: 'A', onScreen: 'First' }, { verbal: 'B', onScreen: 'Second' }] }).hooks.map((h) => h.id) as [string, string];
  const [one, two] = e.run<{ sequences: { sequenceId: string }[] }>('build_ads', { scriptIds: [script.scriptId], hookIds: hooks }).sequences.map((s) => s.sequenceId) as [string, string];
  const seq = (id: string) => e.project.sequences[id]!;
  const on = (id: string, role: string) => seq(id).tracks.find((t) => t.role === role)!.clips;
  const texts = (id: string) => on(id, 'overlay').flatMap((c) => c.text?.text ?? []);
  const changes = (id: string) => changesIn(e.project, seq(id));
  const beat = (beatId: string, fields: object) => e.run('set_beat', { scriptId: script.scriptId, beatId, ...fields });
  const renew = (sequenceIds: string[], more: object = {}) => e.run<{ renewed: { sequenceId: string; changed: string[] }[]; left: { sequenceId: string; reason: string }[] }>('renew_ads', { sequenceIds, ...more });
  return { e, script: script.scriptId, demo, last, hooks, one, two, seq, on, texts, changes, beat, renew };
}

describe('what an ad was built from', () => {
  it('says what is different by now, and nothing when it is not', () => {
    const { e, demo, last, hooks, one, two, changes, beat } = ads();
    const both = () => [changes(one), changes(two)];
    expect(both()).toEqual([[], []]);
    // The line is spoken in a recording, so other words on paper change nothing in the ad.
    beat(demo, { vo: 'It works for you in two weeks.', voAssetId: 'ast_voice' });
    beat(last, { visual: 'The bottle on a table', name: 'The offer' });
    e.run('set_ad_settings', { platforms: ['tiktok'] });
    expect(both()).toEqual([[], []]);

    e.run('set_hook', { hookId: hooks[1], onScreen: 'Better' });
    expect(both()).toEqual([[], ['hook']]);
    beat(demo, { overlay: 'Three drops' });
    e.run('set_hook', { hookId: hooks[0], assetId: 'ast_wide', sourceIn: 12 });
    expect(both()).toEqual([['script', 'pictures'], ['hook', 'script']]);
    beat(demo, { voAssetId: null });
    e.run('set_ad_settings', { musicAssetId: null, captionPreset: 'clean' });
    e.run('set_brand', { colors: ['#ffffff', '#101010', '#ff0055'] });
    expect(changes(one)).toEqual(['script', 'voices', 'pictures', 'brand', 'music', 'captions']);
  });

  it('notices another picture of the product and another button only where they are shown', () => {
    const { e, last, one, changes, beat } = ads();
    e.run('add_assets', { assets: [{ ...e.project.assets.ast_still!, id: 'ast_cut', name: 'cut.png', role: 'cutout', hasAlpha: true }] });
    e.run('set_product', { imageAssetIds: ['ast_still', 'ast_cut'] });
    expect(changes(one)).toEqual(['pictures']);
    e.run('set_product', { imageAssetIds: ['ast_still'] });
    beat(last, { assetId: 'ast_wide' });
    beat(last, { button: 'Get both' });
    expect(changes(one)).toEqual(['script', 'pictures']);
  });
});

describe('what an ad has already', () => {
  it('is not missing in it when somebody has put it there by hand', () => {
    const { e, demo, last, hooks, one, seq, on, changes, beat } = ads();
    e.run('activate_sequence', { sequenceId: one });
    beat(demo, { overlay: 'Three *drops*', voAssetId: 'ast_slow', assetId: 'ast_wide', sourceIn: 12 });
    beat(last, { overlay: 'Ends on Sunday', button: 'Get both' });
    e.run('set_hook', { hookId: hooks[0], onScreen: 'Better' });
    const texts = on(one, 'overlay').filter((c) => c.text);
    e.run('set_text', { clipIds: [texts[1]!.id], text: 'Three drops' });
    expect(changes(one)).toEqual(['hook', 'script', 'voices', 'pictures']);
    e.run('replace_media', { clipIds: [on(one, 'voice')[0]!.id], assetId: 'ast_slow' });
    expect(changes(one)).toEqual(['hook', 'script', 'pictures']);
    e.run('replace_media', { clipIds: [on(one, 'main')[1]!.id], assetId: 'ast_wide' });
    // Another moment of that file is another picture.
    expect(changes(one)).toEqual(['hook', 'script', 'pictures']);
    e.run('replace_media', { clipIds: [on(one, 'main')[1]!.id], assetId: 'ast_wide', from: 12 });
    for (const text of ['Ends on Sunday', 'Get both']) e.run('add_text', { text, at: 8, duration: 1 });
    expect(changes(one)).toEqual(['hook']);
    // What it says is on paper only, so nobody can tell whether that is in the ad.
    e.run('set_text', { clipIds: [texts[0]!.id], text: 'better' });
    expect(changes(one)).toEqual(['hook']);
    e.run('set_hook', { hookId: hooks[0], voAssetId: 'ast_voice' });
    expect(changes(one)).toEqual(['voices']);
    e.run('add_clip', { assetId: 'ast_voice', at: 0, role: 'voice', mode: 'overwrite' });
    expect(changes(one)).toEqual([]);
    expect(holdsWork(seq(one), 'plan')).toBe(true);
  });

  it('is measured by the original in a translation, which speaks with voices of its own', () => {
    const { e, demo, one, two, changes, beat, renew } = ads();
    const translate = (sequenceId: string) => e.run<{ sequenceId: string }>('dub_sequence', { sequenceId, language: 'de', lines: [{ at: 0, until: 1, latest: 2, original: 'Stop.', text: 'Halt.', clipIds: [] }] }).sequenceId;
    const german = translate(one);
    beat(demo, { overlay: 'Three drops', voAssetId: 'ast_slow' });
    expect([changes(one), changes(german)]).toEqual([['script', 'voices'], []]);
    renew([one]);
    expect([changes(one), changes(german)]).toEqual([[], ['script']]);
    expect(changes(translate(one))).toEqual([]);
    e.run('delete_sequence', { sequenceId: one });
    expect([changes(german), changes(two)]).toEqual([[], ['script', 'voices']]);
  });
});

describe('work on an ad', () => {
  it('is noted for the part it was done in, and is gone again when it is undone', () => {
    const { e, one, two, seq, on } = ads();
    e.run('activate_sequence', { sequenceId: one });
    e.run('set_track', { trackId: seq(one).tracks[0]!.id, solo: true });
    e.run('set_sequence', { sequenceId: one, name: 'Mine' });
    expect(holdsWork(seq(one), 'plan')).toBe(false);

    e.run('set_text', { clipIds: [on(one, 'overlay')[0]!.id], text: 'Mine' });
    expect(seq(one).built!.worked).toEqual({ opening: true });
    // A longer opening moves everything after it, which is no change of it.
    e.run('trim_clip', { clipId: on(one, 'main')[0]!.id, endBy: 0.5 });
    expect(seq(one).built!.worked).toEqual({ opening: true });
    expect([holdsWork(seq(one), 'body'), holdsWork(seq(one), 'all'), holdsWork(seq(one), 'plan')]).toEqual([false, true, true]);
    const before = e.project;
    e.run('replace_media', { clipIds: [on(one, 'main')[1]!.id], assetId: 'ast_wide' });
    expect(seq(one).built!.worked).toEqual({ opening: true, body: true });
    expect(undo(e.project, e.history)!.project.sequences[one]).toEqual(before.sequences[one]);
    expect(holdsWork(seq(two), 'plan')).toBe(false);
  });

  it('is not a word that was heard wrong and is put right everywhere', () => {
    const { e, one, two, seq, on } = ads();
    e.run('fix_words', { words: [{ assetId: 'ast_voice', index: 1, text: 'Serum X' }] });
    expect(on(one, 'captions').some((c) => c.caption!.words.some((w) => w.text === 'Serum X'))).toBe(true);
    expect([holdsWork(seq(one), 'plan'), holdsWork(seq(two), 'plan')]).toEqual([false, false]);
  });

  it('goes along into copies and into the others, where only building anew would lose it', () => {
    const { e, one, two, seq, on } = ads();
    e.run('activate_sequence', { sequenceId: one });
    const { sequenceId: square } = e.run<{ sequenceId: string }>('duplicate_sequence', { aspect: '1:1' });
    expect(holdsWork(seq(square), 'plan')).toBe(false);
    e.run('activate_sequence', { sequenceId: one });
    e.run('set_text', { clipIds: [on(one, 'overlay')[1]!.id], text: 'Mine' });
    e.run('update_versions', { from: one, to: [two], part: 'body' });
    e.run('update_versions', { from: one, to: [square], part: 'all' });
    for (const id of [two, square]) expect([holdsWork(seq(id), 'all'), holdsWork(seq(id), 'plan')]).toEqual([false, true]);
  });

  it('is not replaced by the AI unless the person agreed', () => {
    const { e, one, two, on } = ads();
    e.run('activate_sequence', { sequenceId: two });
    e.run('set_text', { clipIds: [on(two, 'overlay')[1]!.id], text: 'Mine' });
    const update = { from: one, to: [two], part: 'body' };
    expect(() => e.run('update_versions', update, { actor: 'ai' })).toThrow(/Somebody has worked on/);
    e.run('update_versions', { ...update, anyway: true }, { actor: 'ai' });
    expect(on(two, 'overlay').some((c) => c.text?.text === 'Mine')).toBe(false);
  });

  it('keeps the AI from none of the other versions, and tells it what it left', () => {
    const { e, script, hooks, one, two, seq, on } = ads();
    const [third] = e.run<{ sequences: { sequenceId: string }[] }>('build_ads', { scriptIds: [script], hookIds: [hooks[0]] }).sequences;
    for (const id of [one, two]) {
      e.run('activate_sequence', { sequenceId: id });
      e.run('set_text', { clipIds: [on(id, 'overlay')[1]!.id], text: id });
    }
    const update = { from: one, to: [one, two, third!.sequenceId], part: 'body' };
    // A person sees beforehand which ones cannot be, so nothing is left out in silence.
    const { updated, left } = e.run<{ updated: { sequenceId: string }[]; left: { sequenceId: string; reason: string }[] }>('update_versions', update, { actor: 'ai' });
    expect(updated.map((u) => u.sequenceId)).toEqual([third!.sequenceId]);
    expect(left).toEqual([{ sequenceId: two, name: seq(two).name, reason: expect.stringMatching(/^Somebody has worked on .* anyway\. Otherwise ask the person first\.$/) }]);
    expect(on(two, 'overlay').some((c) => c.text?.text === two)).toBe(true);
    expect(on(third!.sequenceId, 'overlay').some((c) => c.text?.text === one)).toBe(true);
    expect(() => e.run('update_versions', { from: one, to: [one], part: 'body' })).toThrow('is the one the others are updated from');
  });
});

describe('building ads again', () => {
  it('takes in what is new, in the place of the old one', () => {
    const { e, demo, one, two, seq, texts, changes, beat, renew } = ads();
    e.run('set_sequence', { sequenceId: one, name: 'Mine', posts: { tiktok: { title: '', text: 'Hello' } } });
    beat(demo, { overlay: 'Three drops' });
    const [count, others] = [Object.keys(e.project.sequences).length, seq(two)];
    e.run('activate_sequence', { sequenceId: two });
    expect(renew([one])).toMatchObject({ renewed: [{ sequenceId: one, name: 'Mine', changed: ['script'] }], left: [] });
    expect(texts(one)).toContain('Three drops');
    expect(seq(one)).toMatchObject({ id: one, name: 'Mine', posts: { tiktok: { text: 'Hello' } } });
    expect([changes(one), changes(two)]).toEqual([[], ['script']]);
    expect(seq(two)).toBe(others);
    expect(e.project.activeSequenceId).toBe(two);
    expect(Object.keys(e.project.sequences)).toHaveLength(count);
    expect(e.project.ad.variants.map((v) => v.sequenceId)).toEqual([one, two]);
    expect(undo(e.project, e.history)!.project.sequences[one]!.tracks.flatMap((t) => t.clips.map((c) => c.text?.text))).toContain('Two drops');
  });

  it('builds without captions and music what was built without them', () => {
    const { e, script, hooks, renew, on, changes } = ads();
    const [made] = e.run<{ sequences: { sequenceId: string }[] }>('build_ads', { scriptIds: [script], hookIds: [hooks[0]], captions: false, music: false }).sequences;
    e.run('set_ad_settings', { captionPreset: 'clean', musicAssetId: null });
    expect(changes(made!.sequenceId)).toEqual([]);
    renew([made!.sequenceId]);
    expect([on(made!.sequenceId, 'music'), on(made!.sequenceId, 'captions')]).toEqual([[], []]);
  });

  it('leaves alone what somebody has worked on, what has results, and what the plan does not know any more', () => {
    const { e, demo, hooks, one, two, seq, on, texts, beat, renew } = ads();
    e.run('activate_sequence', { sequenceId: one });
    const last = on(one, 'main').at(-1)!;
    e.run('delete_ranges', { ranges: [{ start: clipEnd(last) / 30 - 1, end: clipEnd(last) / 30 }] });
    beat(demo, { overlay: 'Three drops' });
    const before = seq(one);
    expect(renew([one, two]).left).toEqual([{ sequenceId: one, name: before.name, reason: 'Somebody has worked on it, and that would be lost.' }]);
    expect(seq(one)).toBe(before);
    expect(texts(two)).toContain('Three drops');
    renew([one], { anyway: true });
    expect(texts(one)).toContain('Three drops');

    e.project = { ...e.project, ad: { ...e.project.ad, results: { source: 'ads.csv', readAt: 1, rows: [{ name: 'x', sequenceId: one } as never] } } };
    e.run('remove_ideas', { ids: [hooks[1]] });
    expect(renew([one, two], { anyway: true }).left.map((l) => l.reason)).toEqual([expect.stringContaining('It has results'), 'The hook it was built with is gone.']);
  });

  it('asks about ads from before anybody noted this', () => {
    const { e, one, renew } = ads();
    const { built: _, ...old } = e.project.sequences[one]!;
    e.project = { ...e.project, sequences: { ...e.project.sequences, [one]: old } };
    expect(renew([one]).left[0]!.reason).toMatch(/^It was built before/);
    expect(renew([one], { anyway: true }).renewed).toHaveLength(1);
    expect(holdsWork(e.project.sequences[one]!, 'plan')).toBe(false);
  });
});

describe('taking over only the new recordings', () => {
  /** The first ad holds work, and the plan has a slower recording of the line in the middle by now. */
  function spokenAnew() {
    const all = ads();
    const { e, demo, one, on, beat } = all;
    e.run('activate_sequence', { sequenceId: one });
    e.run('set_text', { clipIds: [on(one, 'overlay')[1]!.id], text: 'Mine' });
    e.run('set_audio', { clipIds: [on(one, 'voice')[0]!.id], volume: -3 });
    beat(demo, { voAssetId: 'ast_slow' });
    return all;
  }
  /** Start and length in frames. */
  const times = (clips: { start: number; duration: number }[]) => clips.map((c) => [c.start, c.duration]);

  it('lets everything go along with them, and keeps what somebody has done', () => {
    const { e, one, two, seq, on, texts, changes, renew } = spokenAnew();
    e.run('activate_sequence', { sequenceId: two });
    const [shots, titles, others] = [times(on(one, 'main')), on(one, 'overlay').length, seq(one).built!.worked];
    const [opening, middle, end] = shots as [number[], number[], number[]];
    expect(renew([one, two], { only: 'voices' })).toMatchObject({ renewed: [{ sequenceId: one, changed: ['voices'] }, { sequenceId: two, changed: ['voices'] }], left: [] });

    // The line takes 9 seconds instead of 6. It is heard to its end, as loud as somebody made the old one, and its scene lasts as long.
    expect(on(one, 'voice').map((c) => [c.assetId, c.start, c.duration, c.beat, c.audio.volume, c.audio.compress])).toEqual([['ast_slow', middle[0], 270, 'demo', -3, 0.3]]);
    expect(times(on(one, 'main'))).toEqual([opening, [middle[0], middle[1]! + 90], [end[0]! + 90, end[1]]]);
    expect(texts(one)).toContain('Mine');
    expect(on(one, 'overlay')).toHaveLength(titles);
    expect(clipEnd(on(one, 'music').at(-1)!)).toBe(clipEnd(on(one, 'main').at(-1)!));
    // The captions run with the new recording.
    const said = on(one, 'captions').flatMap((c) => c.caption!.words.filter((w) => w.ref).map((w) => [w.ref, Math.round((c.start / 30 + w.start - middle[0]! / 30) * 100) / 100]));
    expect(said.map(([ref]) => ref)).toEqual(slowly.map((_, i) => `ast_slow:${i}`));
    slowly.forEach((w, i) => expect(said[i]![1]).toBeCloseTo(w.start, 1));

    expect([changes(one), changes(two)]).toEqual([[], []]);
    expect(seq(one).built!.worked).toEqual(others);
    expect([holdsWork(seq(one), 'plan'), holdsWork(seq(two), 'plan')]).toEqual([true, false]);
    expect(e.project.activeSequenceId).toBe(two);
    expect(undo(e.project, e.history)!.project.sequences[one]!.tracks.flatMap((t) => t.clips.map((c) => c.assetId))).toContain('ast_voice');
  });

  it('makes a scene shorter when they are, also when somebody has cut the old one into pieces', () => {
    const { e, demo, one, on, beat, renew } = spokenAnew();
    renew([one], { only: 'voices' });
    const [, middle] = times(on(one, 'main'));
    e.run('split_clip', { clipIds: [on(one, 'voice')[0]!.id], at: middle![0]! / 30 + 2 });
    expect(on(one, 'voice')).toHaveLength(2);
    beat(demo, { voAssetId: 'ast_voice' });
    renew([one], { only: 'voices' });
    expect(on(one, 'voice').map((c) => [c.assetId, c.start, c.duration])).toEqual([['ast_voice', middle![0], 180]]);
    expect(times(on(one, 'main'))[1]).toEqual([middle![0], middle![1]! - 90]);
  });

  it('is what the AI is told of when an ad with new recordings holds work', () => {
    const { e, demo, one, beat } = spokenAnew();
    const reason = (): string => e.run<{ left: { reason: string }[] }>('renew_ads', { sequenceIds: [one] }, { actor: 'ai' }).left[0]!.reason;
    expect(reason()).toMatch(/^Somebody has worked on it.* With only "voices" .* Otherwise ask the person first\.$/);
    beat(demo, { voAssetId: 'ast_voice', overlay: 'Three drops' });
    expect(reason()).not.toContain('voices');
  });

  it('says why when it cannot be done', () => {
    const { e, demo, one, two, seq, on, beat, renew } = spokenAnew();
    const why = (id: string) => renew([id], { only: 'voices' }).left[0]?.reason;
    e.run('delete_clips', { clipIds: [on(one, 'voice')[0]!.id] });
    const before = seq(one);
    expect(why(one)).toMatch(/^Its lines are not those of the script any more/);
    expect(seq(one)).toBe(before);
    expect(e.run<{ left: { reason: string }[] }>('renew_ads', { sequenceIds: [two], only: 'voices' }, { transcripts: {} }).left[0]!.reason).toMatch(/^Nobody has listened to "slow" yet/);
    beat(demo, { voAssetId: 'ast_voice' });
    expect(why(two)).toBe('It has the recordings of the script already.');
  });
});

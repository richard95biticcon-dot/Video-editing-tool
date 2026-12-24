import { describe, expect, it } from 'vitest';
import { wordsText } from '../captions';
import { clipEnd } from '../timeline';
import { CommandError } from './index';
import { Editor } from './testing';

const HOOK = { verbal: 'Stop scrubbing pans.', onScreen: 'STOP', visual: 'A burned pan', trigger: 'pain', formula: 'command' };
const failure = (run: () => unknown): CommandError => {
  try {
    run();
  } catch (error) {
    return error as CommandError;
  }
  throw new Error('It worked.');
};

describe('ideas for an ad', () => {
  it('open on the picture that was named together with them', () => {
    const e = new Editor();
    e.run('add_hooks', { hooks: [{ ...HOOK, assetId: 'ast_wide', sourceIn: 3 }, HOOK] });
    expect(e.project.ad.hooks.map(({ assetId, sourceIn }) => [assetId, sourceIn])).toEqual([['ast_wide', 3], [null, 0]]);
    expect(() => e.run('add_hooks', { hooks: [{ ...HOOK, assetId: 'ast_gone' }] })).toThrow('ast_gone');
    expect(e.project.ad.hooks).toHaveLength(2);
  });

  it('may be an angle of somebody\'s own, and one that is not there is told from those that are', () => {
    const e = new Editor();
    e.run('add_angles', { angles: [{ title: 'Three weeks', premise: 'The old one lasted three weeks.' }] });
    const [angle] = e.project.ad.angles;
    expect(angle).toMatchObject({ patternId: 'custom', title: 'Three weeks' });
    expect(failure(() => e.run('set_angle', { angleId: 'ang_gone', picked: true }))).toMatchObject({ message: 'No angle "ang_gone".', hint: `Angles: ${angle!.id}.` });
    expect(failure(() => new Editor().run('set_angle', { angleId: 'ang_gone', picked: true })).hint).toContain('none yet; use "Add angles"');
  });
});

describe('a review in a script', () => {
  const proof = [{ kind: 'testimonial', text: 'Smells like a cabin.', source: 'Priya' }, { kind: 'stat', text: '4.9 out of 5', source: '' }];
  const beats = [{ role: 'proof', review: 'smells like a cabin' }];

  it('is one that somebody wrote', () => {
    const e = new Editor({ actor: 'ai' });
    expect(failure(() => e.run('add_script', { title: 'A', beats })).hint).toContain('Only a customer can write one.');
    e.run('set_product', { proof });
    const [said, stat] = e.project.ad.product.proof;
    const { scriptId, beats: [beat] } = e.run<{ scriptId: string; beats: { id: string }[] }>('add_script', { title: 'A', beats });
    expect(e.project.ad.scripts[0]!.beats[0]!.review).toBe(said!.id);
    for (const review of ['Best candle ever!', stat!.id]) expect(failure(() => e.run('set_beat', { scriptId, beatId: beat!.id, review })).hint).toContain('Smells like a cabin.');
    e.run('set_beat', { scriptId, beatId: beat!.id, review: null });
    expect(e.project.ad.scripts[0]!.beats[0]!.review).toBeNull();
  });

  it('is still the same one after the list was changed or its words were corrected', () => {
    const e = new Editor();
    e.run('set_product', { proof });
    const [said, stat] = e.project.ad.product.proof;
    e.run('set_product', { proof: [{ kind: 'guarantee', text: 'Returns within 30 days' }, ...proof] });
    expect(e.project.ad.product.proof.map((p) => p.id).slice(1)).toEqual([said!.id, stat!.id]);
    e.run('set_product', { proof: [{ kind: 'testimonial', text: 'My flat smells like a cabin.' }, proof[1]] });
    e.run('set_product', { proof: [{ kind: 'testimonial', text: 'Smells like a cabin.' }, proof[1]] });
    expect(e.project.ad.product.proof[1]!.id).toBe(stat!.id);
    const [first] = e.project.ad.product.proof;
    e.run('set_product', { proof: [{ kind: 'testimonial', text: 'My whole flat smells like a cabin.' }, proof[1]] });
    expect(e.project.ad.product.proof[0]!.id).toBe(first!.id);
  });
});

describe('an ad with one line recorded at home and one made by a service', () => {
  /** The second line, its own voice, was written down. The first one was not, so its words are only known from the script. */
  function build() {
    const e = new Editor({ transcripts: { ast_made: { assetId: 'ast_made', language: 'en', provider: 'test', words: [{ text: 'Soy', start: 0, end: 0.4 }, { text: 'wax.', start: 0.4, end: 1 }] } } });
    const { ast_voice: voice, ast_music: music } = e.project.assets;
    e.run('add_assets', { assets: [{ ...voice!, id: 'ast_home', duration: 6, loudness: -24 }, { ...voice!, id: 'ast_made', duration: 2, loudness: -13 }, { ...music!, id: 'ast_bed', loudness: -16 }] });
    e.run('set_ad_settings', { musicAssetId: 'ast_bed' });
    const { scriptId, beats } = e.run<{ scriptId: string; beats: { id: string }[] }>('add_script', { title: 'Photos', beats: [{ role: 'hook', vo: 'I pour every candle by hand.', seconds: 3 }, { role: 'demo', vo: 'Soy wax.', seconds: 3 }] });
    e.run('set_beat', { scriptId, beatId: beats[0]!.id, voAssetId: 'ast_home', voPart: { assetId: 'ast_home', start: 1, end: 4 } });
    e.run('set_beat', { scriptId, beatId: beats[1]!.id, voAssetId: 'ast_made' });
    e.run('build_ads', { scriptIds: [scriptId], aspects: ['9:16'] });
    return e;
  }

  it('shows the words of the script for as long as they are spoken where nobody has written them down', () => {
    const e = build();
    const captions = e.track('captions').clips;
    expect(captions.map((c) => wordsText(c.caption!.words)).join(' ')).toBe('I pour every candle by hand. Soy wax.');
    const said = captions.filter((c) => c.start < 90);
    // The line takes three seconds, and the last caption goes with its picture a moment later.
    expect([said[0]!.start, clipEnd(said.at(-1)!)]).toEqual([0, 93]);
    expect(e.lastNotes.join(' ')).toContain('Nobody has listened to one of the recordings yet');
  });

  it('is equally loud from line to line, with the music under both', () => {
    const e = build();
    expect(e.track('voice').clips.map((c) => c.audio.volume)).toEqual([8, -3]);
    expect(e.track('music').clips[0]!.audio.volume).toBe(-6);
  });
});

describe('a line that was said in its own shot', () => {
  const filmed = (e: Editor): string => {
    e.run('add_hooks', { hooks: [HOOK] });
    const { id } = e.project.ad.hooks[0]!;
    e.run('set_hook', { hookId: id, assetId: 'ast_wide', voAssetId: 'ast_wide', sourceIn: 2, sourceOut: 5.5 });
    return id;
  };

  it('loses its voice to another picture, and the AI hears how to keep it', () => {
    const e = new Editor({ actor: 'ai' });
    const hookId = filmed(e);
    expect(e.lastNotes).toEqual([]);
    e.run('set_hook', { hookId, assetId: 'ast_still' });
    expect(e.project.ad.hooks[0]).toMatchObject({ assetId: 'ast_still', voAssetId: null });
    const [, voAssetId, voPart] = /voAssetId "(\w+)" and voPart (\{.*\})/.exec(e.lastNotes.join(' '))!;
    e.run('set_hook', { hookId, voAssetId, voPart: JSON.parse(voPart!) });
    expect(e.project.ad.hooks[0]).toMatchObject({ assetId: 'ast_still', voAssetId: 'ast_wide', voPart: { assetId: 'ast_wide', start: 2, end: 5.5 } });
    expect(e.lastNotes).toEqual([]);
  });

  it('is no longer said when its words change, which holds for every recording', () => {
    const e = new Editor({ actor: 'ai' });
    const { scriptId, beats } = e.run<{ scriptId: string; beats: { id: string }[] }>('add_script', { title: 'PAS', beats: [{ role: 'demo', vo: 'Look.', seconds: 2 }] });
    e.run('set_beat', { scriptId, beatId: beats[0]!.id, voAssetId: 'ast_voice' });
    e.run('set_beat', { scriptId, beatId: beats[0]!.id, vo: 'Look at this.' });
    expect(e.lastNotes).toEqual(['It has no voice now: what was recorded says the old words.']);
  });

  it('is seen without a voice by a person, who is told nothing', () => {
    const e = new Editor();
    e.run('set_hook', { hookId: filmed(e), assetId: 'ast_still' });
    expect(e.lastNotes).toEqual([]);
  });
});

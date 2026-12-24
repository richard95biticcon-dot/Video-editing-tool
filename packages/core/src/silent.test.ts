import { describe, expect, it } from 'vitest';
import { beatTimes, totalSeconds } from './beatTimes';
import { changesIn } from './built';
import { Editor } from './commands/testing';
import { describeProduct } from './describe';
import { isSilent, readingSeconds, wordsOfHook } from './silent';
import { clipEnd } from './timeline';

const words = 'This is what happened when I stopped.'.split(' ').map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.35 }));
const LINE = 'Your morning coffee is burnt before you taste it';

/** A script in which nobody speaks, with a hook that has a line to say. */
function quiet({ vo = '' }: { vo?: string } = {}) {
  const e = new Editor({ transcripts: { ast_tall: { assetId: 'ast_tall', language: 'en', provider: 'test', words } } });
  e.run('set_product', { name: 'Brisk Cold Brew', price: '$17.90', offer: 'Free shipping until Sunday', imageAssetIds: ['ast_still'] });
  const { scriptId, beats } = e.run<{ scriptId: string; beats: { id: string }[] }>('add_script', { title: 'Quiet', beats: [
    { role: 'hook', overlay: 'Steeped for 18 hours', seconds: 2.4, source: 'product' },
    { role: 'offer', vo, overlay: 'Brisk Cold Brew, $17.90', seconds: 3, source: 'product' },
    { role: 'cta', overlay: 'Free shipping until Sunday', seconds: 3, source: 'product' },
  ] });
  const [hook] = e.run<{ hooks: { id: string }[] }>('add_hooks', { hooks: [{ verbal: LINE, onScreen: 'burnt again?' }] }).hooks;
  const build = (more: object = {}) => {
    const [{ sequenceId }] = e.run<{ sequences: [{ sequenceId: string }] }>('build_ads', { scriptIds: [scriptId], hookIds: [hook!.id], ...more }).sequences;
    return e.project.sequences[sequenceId]!;
  };
  return { e, scriptId, beats: beats.map((b) => b.id) as [string, string, string], hookId: hook!.id, build, script: () => e.project.ad.scripts[0]!, hook: () => e.project.ad.hooks[0]! };
}
const texts = (seq: ReturnType<ReturnType<typeof quiet>['build']>) => seq.tracks.filter((t) => t.role === 'overlay').flatMap((t) => t.clips.filter((c) => c.text));
const on = (seq: Parameters<typeof texts>[0], role: string) => seq.tracks.filter((t) => t.role === role).flatMap((t) => t.clips);

describe('a script in which nobody speaks', () => {
  const beat = (vo: string, overlay: string, voAssetId: string | null = null) => ({ vo, overlay, voAssetId });
  it('has words in the picture and no line that is spoken or recorded', () => {
    expect(isSilent({ beats: [beat('', 'Two drops'), beat(' ', '')] })).toBe(true);
    expect(isSilent({ beats: [beat('', 'Two drops'), beat('This is it.', '')] })).toBe(false);
    expect(isSilent({ beats: [beat('', 'Two drops'), beat('', '', 'ast_voice')] })).toBe(false);
    // Nothing is written yet, so nobody knows what it will be.
    expect(isSilent({ beats: [beat('', ''), beat('', '')] })).toBe(false);
  });

  it('gives words the time it takes to read them, and never less than two seconds', () => {
    expect(readingSeconds('Two drops')).toBe(2);
    expect(readingSeconds(LINE)).toBeCloseTo(3.95);
    expect(readingSeconds('Half off · until Sunday')).toBeCloseTo(2.2);
    expect(readingSeconds('  ')).toBe(0);
  });

  it('has the line of a hook read, not the few words that would stand beside a voice', () => {
    const { hook } = quiet();
    expect(wordsOfHook({ ...hook(), voAssetId: 'ast_voice' }, true)).toEqual({ vo: '', overlay: LINE, voAssetId: null, voPart: null });
    expect(wordsOfHook({ ...hook(), voAssetId: 'ast_voice' }, false)).toEqual({ vo: LINE, overlay: 'burnt again?', voAssetId: 'ast_voice', voPart: null });
    expect(wordsOfHook({ ...hook(), verbal: '' }, true).overlay).toBe('burnt again?');
  });
});

describe('an ad in which nobody speaks', () => {
  it('shows the line of the hook for as long as its shot, and has no captions', () => {
    const { build, e, script, hook } = quiet();
    const seq = build();
    const [line, name, offer, button] = texts(seq);
    expect([line, name, offer, button].map((c) => c!.text!.text)).toEqual([LINE, 'Brisk Cold Brew\n*$17.90*', 'Free shipping until Sunday', 'Shop now']);
    expect([line!.start, clipEnd(line!)]).toEqual([0, name!.start]);
    expect(line!.duration / 30).toBeCloseTo(readingSeconds(LINE), 1);
    expect(on(seq, 'captions')).toEqual([]);
    expect(on(seq, 'voice')).toEqual([]);
    expect(totalSeconds(beatTimes(e.project.ad, e.project.assets, script(), hook()))).toBeCloseTo(clipEnd(button!) / 30, 1);
  });

  it('does without a voice that was made for another script, and is not out of date because of it', () => {
    const { build, e, hookId } = quiet();
    e.run('set_hook', { hookId, voAssetId: 'ast_voice' });
    const seq = build();
    expect(on(seq, 'voice')).toEqual([]);
    e.run('set_hook', { hookId, voAssetId: null });
    e.run('set_hook', { hookId, onScreen: 'what a waste' });
    expect(changesIn(e.project, e.project.sequences[seq.id]!)).toEqual([]);
    e.run('set_hook', { hookId, verbal: 'Burnt coffee again' });
    expect(changesIn(e.project, e.project.sequences[seq.id]!)).toEqual(['hook']);
  });

  it('lets somebody speak who was filmed saying the hook', () => {
    const { build, e, hookId } = quiet();
    e.run('set_hook', { hookId, verbal: 'This is what happened when I stopped.', assetId: 'ast_tall', voAssetId: 'ast_tall', sourceIn: 0, sourceOut: 2.8 });
    const seq = build();
    expect(on(seq, 'main')[0]).toMatchObject({ assetId: 'ast_tall', audio: { muted: false } });
    expect(texts(seq)[0]!.text!.text).toBe('burnt again?');
    expect(on(seq, 'captions').length).toBeGreaterThan(0);
  });

  it('is heard again as soon as one line is written', () => {
    const { build, e, script, beats, scriptId } = quiet();
    e.run('set_beat', { scriptId, beatId: beats[1], vo: 'This is Brisk.' });
    expect(isSilent(script())).toBe(false);
    const seq = build();
    expect(texts(seq)[0]!.text!.text).toBe('burnt again?');
    expect(on(seq, 'captions')[0]!.caption!.words.map((w) => w.text).join(' ')).toMatch(/^Your morning/);
  });

  it('tells the copilot that its words are read', () => {
    expect(describeProduct(quiet().e.project)).toMatch(/Script \S+ "Quiet" [\d.]+s, nobody speaks/);
    expect(describeProduct(quiet({ vo: 'This is Brisk.' }).e.project)).not.toContain('nobody speaks');
  });
});

describe('a name and its price in the picture', () => {
  it('stand on two lines, and a short price stays on its label', () => {
    const { build, e, beats, scriptId } = quiet();
    const second = () => texts(build())[1]!.text!;
    const both = second();
    e.run('set_beat', { scriptId, beatId: beats[1], overlay: '$17.90' });
    const price = second();
    expect([both.style.box.mode, price.style.box.mode]).toEqual(['none', 'block']);
    expect(price.text).toBe('$17.90');
    e.run('set_beat', { scriptId, beatId: beats[1], overlay: 'Four for *$17.90*, delivered' });
    expect(second().text).toBe('Four for *$17.90*, delivered');
  });
});

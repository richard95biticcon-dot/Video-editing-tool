import { describe, expect, it } from 'vitest';
import type { Transcript } from '../types';
import { Editor } from './testing';

/** What is said in a file, each line at its second, four words a second. */
const heard = (assetId: string, ...lines: [number, string][]): Transcript =>
  ({ assetId, language: 'en', words: lines.flatMap(([at, line]) => line.split(' ').map((text, i) => ({ text, start: at + i * 0.25, end: at + i * 0.25 + 0.2 }))) }) as unknown as Transcript;

const SCRIPT = ['Your egg sticks to the pan again.', 'This pan lets go of everything.', 'Try it for thirty nights.'];

interface Answer {
  lines: { id: string; used: { assetId: string; start: number; end: number; as: string } | null; kept: boolean; others: { start: number; why: string }[] }[];
}

/** An ad of three beats and a hook, and one long recording in which the lines were said. */
function session(...said: Transcript[]) {
  const e = new Editor({ transcripts: Object.fromEntries((said.length ? said : [heard('ast_wide', [2, SCRIPT[0]!], [6, `${SCRIPT[1]} `.trim()], [10, 'This um pan lets go of everything.'], [15, SCRIPT[2]!], [17, 'Was that good?'])]).map((t) => [t.assetId, t])) });
  const { scriptId, beats } = e.run<{ scriptId: string; beats: { id: string }[] }>('add_script', { title: 'A', beats: SCRIPT.map((vo, i) => ({ role: ['problem', 'demo', 'cta'][i], vo, seconds: 3 })) });
  const find = (input: object = {}) => e.run<Answer>('find_takes', { ids: [scriptId], ...input }).lines;
  const beat = (i: number) => e.project.ad.scripts[0]!.beats[i]!;
  const set = (i: number, input: object) => e.run('set_beat', { scriptId, beatId: beats[i]!.id, ...input });
  const build = () => {
    const { sequences } = e.run<{ sequences: { sequenceId: string }[] }>('build_ads', { scriptIds: [scriptId], aspects: ['16:9'] });
    e.run('activate_sequence', { sequenceId: sequences[0]!.sequenceId });
  };
  return { e, scriptId, find, beat, set, build };
}

describe('find_takes', () => {
  it('gives every beat its shot, with its own sound', () => {
    const { find, beat } = session();
    const lines = find();
    expect(lines.map((l) => l.used?.as)).toEqual(['shot', 'shot', 'shot']);
    expect(beat(0)).toMatchObject({ assetId: 'ast_wide', voAssetId: 'ast_wide', sourceIn: 1.92, sourceOut: 3.84, source: 'footage' });
    expect(beat(1)).toMatchObject({ sourceIn: 5.92 });
    expect(lines[1]!.others).toMatchObject([{ start: 9.92, why: 'Word for word, an "um"' }]);
  });

  it('makes an ad that says the script, and stops before the next words', () => {
    const { e, find, build, beat } = session();
    find();
    // "Try it for thirty nights." ends at 16.2, and at 17 somebody asks a question.
    expect(beat(2).sourceNext).toBe(17);
    build();
    const clips = e.track('main').clips.map((c) => ({ from: c.sourceIn, to: Math.round((c.sourceIn + c.duration / 30) * 100) / 100, muted: c.audio.muted }));
    expect(clips).toHaveLength(3);
    expect(clips[0]).toMatchObject({ from: 1.92, muted: false });
    expect(clips[2]!.to).toBeLessThanOrEqual(17.02);
    expect(e.track('voice').clips).toEqual([]);
    expect(e.track('captions').clips.flatMap((c) => c.caption!.words.map((w) => w.text)).join(' ')).toBe(SCRIPT.join(' '));
  });

  it('keeps a chosen picture and lays the voice of the take over it', () => {
    const { e, find, set, build, beat } = session();
    set(1, { assetId: 'ast_still' });
    expect(find()[1]!.used).toMatchObject({ as: 'voice' });
    expect(beat(1)).toMatchObject({ assetId: 'ast_still', voAssetId: 'ast_wide', voPart: { assetId: 'ast_wide', start: 5.92 } });
    build();
    expect(e.track('voice').clips).toMatchObject([{ assetId: 'ast_wide', kind: 'audio', sourceIn: 5.92 }]);
    const [voice] = e.track('voice').clips;
    // What follows begins when the line is over, not when the whole recording is.
    expect(e.track('main').clips[2]!.start - voice!.start).toBeLessThan(65);
    expect(e.track('captions').clips.flatMap((c) => c.caption!.words.map((w) => w.text)).join(' ')).toBe(SCRIPT.join(' '));
  });

  it('lays the voice of one take over the picture of another one from the same file', () => {
    const { e, find, set, build } = session();
    const { assetId, start, end } = find()[1]!.used!;
    set(1, { sourceIn: 9.92, sourceOut: 12, voAssetId: assetId, voPart: { assetId, start, end } });
    build();
    expect(e.track('main').clips[1]).toMatchObject({ assetId: 'ast_wide', sourceIn: 9.92, audio: { muted: true } });
    expect(e.track('voice').clips).toMatchObject([{ assetId: 'ast_wide', kind: 'audio', sourceIn: 5.92 }]);
  });

  it('leaves a line alone that has a voice, unless it is told otherwise', () => {
    const { find, set, beat } = session();
    set(0, { voAssetId: 'ast_voice', assetId: 'ast_still' });
    expect(find()[0]).toMatchObject({ used: null, kept: true, others: [{ start: 1.92 }] });
    expect(beat(0)).toMatchObject({ voAssetId: 'ast_voice', assetId: 'ast_still' });
    find({ replace: true });
    expect(beat(0)).toMatchObject({ voAssetId: 'ast_wide', assetId: 'ast_wide' });
  });

  it('uses the lines of a voice that was recorded in one go', () => {
    const { e, find, beat, build } = session(heard('ast_music', [1, SCRIPT[0]!], [5, SCRIPT[1]!], [9, SCRIPT[2]!]));
    e.run('set_asset', { assetIds: ['ast_music'], role: 'voiceover' });
    expect(find().map((l) => l.used?.as)).toEqual(['voice', 'voice', 'voice']);
    expect(beat(0)).toMatchObject({ assetId: null, voPart: { start: 0.92 } });
    build();
    expect(e.track('voice').clips.map((c) => c.sourceIn)).toEqual([0.92, 4.92, 8.92]);
  });

  it('prefers what was filmed to an equally good voice while the card has no picture', () => {
    const [filmed, spoken] = [heard('ast_wide', [2, SCRIPT[0]!], [6, SCRIPT[1]!], [10, SCRIPT[1]!], [20, 'Try it for forty nights.']), heard('ast_music', [1, SCRIPT[0]!], [5, SCRIPT[1]!], [9, SCRIPT[2]!])];
    const { e, find, set, beat } = session(filmed, spoken);
    e.run('set_asset', { assetIds: ['ast_music'], role: 'voiceover' });
    set(0, { assetId: 'ast_still' });
    // Over the picture that is there the later recording counts. Of two filmed goes it is the later one, and a wrong word is not as good.
    expect(find().map((l) => l.used)).toMatchObject([{ assetId: 'ast_music', as: 'voice' }, { assetId: 'ast_wide', start: 9.92, as: 'shot' }, { assetId: 'ast_music', as: 'voice' }]);
    expect(find({ replace: true })[0]!.used).toMatchObject({ assetId: 'ast_wide', as: 'shot' });
    expect(beat(0).assetId).toBe('ast_wide');
  });

  it('forgets the part with the voice, and where the next words begin with the shot', () => {
    const { find, set, beat } = session();
    find();
    set(2, { sourceOut: 16 });
    expect(beat(2).sourceNext).toBeUndefined();
    set(1, { assetId: 'ast_still' });
    find();
    set(1, { voAssetId: 'ast_voice' });
    expect(beat(1).voPart).toBeUndefined();
  });

  it('does not take music, or a voice that was made for the line, for a recording', () => {
    const { e, find } = session(heard('ast_music', [1, SCRIPT[0]!]), heard('ast_voice', [0, SCRIPT[0]!]));
    e.project = { ...e.project, assets: { ...e.project.assets, ast_voice: { ...e.project.assets.ast_voice!, ai: { provider: 'elevenlabs', model: 'eleven', capability: 'voiceover' } as never } } };
    expect(() => find()).toThrow('None of these lines is said');
  });

  it('says what is missing', () => {
    const { e, find, scriptId } = session();
    expect(() => find({ assetIds: ['ast_tall'] })).toThrow('"tall.mp4" has no transcript');
    expect(() => e.run('find_takes', { ids: ['bea_x'] })).toThrow('No script, hook or beat "bea_x"');
    const { hooks } = e.run<{ hooks: { id: string }[] }>('add_hooks', { hooks: [{ verbal: 'Nobody has said this one yet.' }] });
    expect(e.run<Answer>('find_takes', { ids: [scriptId, hooks[0]!.id] }).lines.map((l) => Boolean(l.used))).toEqual([true, true, true, false]);
  });

  it('names the recordings in which nothing could be looked for', () => {
    const { e, scriptId } = session();
    e.run('set_asset', { assetIds: ['ast_tall'], role: 'broll' });
    // Music is no recording, and nobody expects a line in b-roll.
    expect(e.run<{ notHeard: string[] }>('find_takes', { ids: [scriptId] }).notHeard).toEqual(['ast_voice']);
    expect(() => session(heard('ast_wide', [1, 'Quite another story about the garden.'])).find()).toThrow('None of these lines is said');
  });
});

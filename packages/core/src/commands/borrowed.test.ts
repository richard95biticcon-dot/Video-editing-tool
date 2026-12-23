import { describe, expect, it } from 'vitest';
import { ROLE_CRAFT } from '../marketing/roles';
import { SHOTS } from '../marketing/shots';
import { Editor } from './testing';

const beats = [{ role: 'hook', seconds: 3 }, { role: 'problem', seconds: 6, counted: { shots: 3, words: 14 } }, { role: 'mechanism', seconds: 9, goal: 'Explain it twice.' }, { role: 'cta', seconds: 2 }];
const keep = (e: Editor, input: object = {}) => e.run<{ structureId: string }>('keep_structure', { beats, ...input }).structureId;

describe('the structure of another ad', () => {
  it('is kept with shares instead of seconds, and says for each role what it needs', () => {
    const e = new Editor();
    const id = keep(e);
    expect(e.project.ad.structures).toEqual([expect.objectContaining({ id, name: 'Problem, how it works', seconds: [15, 27], from: { assetId: null, seconds: 20 } })]);
    const [hook, problem, mechanism] = e.project.ad.structures![0]!.beats;
    expect(hook).toMatchObject({ share: 0.15, ...ROLE_CRAFT.hook });
    expect(problem).toMatchObject({ share: 0.3, counted: { shots: 3, words: 14 }, vo: ROLE_CRAFT.problem.vo });
    expect(mechanism).toMatchObject({ share: 0.45, goal: 'Explain it twice.', vo: ROLE_CRAFT.mechanism.vo });
  });

  it('can be put right, and stays the one it was', () => {
    const e = new Editor();
    const [first, second] = [keep(e, { name: 'First' }), keep(e, { name: 'Second' })];
    expect(e.project.ad.structures!.map((s) => s.id)).toEqual([second, first]);
    keep(e, { structureId: first, beats: beats.map((b, i) => (i === 1 ? { ...b, role: 'story' } : b)) });
    expect(e.project.ad.structures![1]).toMatchObject({ id: first, name: 'First', beats: [{}, { role: 'story', name: 'Story' }, {}, {}] });
    expect(() => keep(e, { structureId: 'str_gone' })).toThrow(/str_gone/);
  });

  it('is called after its beats until somebody gives it a name', () => {
    const e = new Editor();
    const id = keep(e);
    const other = beats.map((b, i) => (i === 1 ? { ...b, role: 'story' } : b));
    keep(e, { structureId: id, beats: other });
    expect(e.project.ad.structures![0]!.name).toBe('Story, how it works');
    keep(e, { structureId: id, beats: other, name: 'The confession' });
    keep(e, { structureId: id });
    expect(e.project.ad.structures![0]!.name).toBe('The confession');
  });

  it('shows something else in the second beat of a kind', () => {
    const e = new Editor();
    keep(e, { beats: [{ role: 'hook', seconds: 2 }, { role: 'demo', seconds: 4 }, { role: 'demo', seconds: 4 }, { role: 'demo', seconds: 4, shots: ['pov'] }] });
    const [, first, second, own] = e.project.ad.structures![0]!.beats.map((b) => b.shots);
    expect(first).toEqual(ROLE_CRAFT.demo.shots);
    expect(second![0]).toBe(ROLE_CRAFT.demo.shots[1]);
    expect([...second!].sort()).toEqual([...first!].sort());
    expect(own).toEqual(['pov']);
  });

  it('has nothing in it of what the ad says', () => {
    const assetId = 'ast_wide';
    const words = 'I threw out my Halden pan after 41 days of all this mess.'.split(' ').map((text, i) => ({ text, start: i, end: i + 0.8 }));
    const e = new Editor({ transcripts: { [assetId]: { assetId, language: 'en', provider: 'test', words } } });
    const said = (vo: string) => () => keep(e, { assetId, beats: beats.map((b, i) => (i === 1 ? { ...b, vo } : b)) });
    expect(said('Tell them about the days of all this mess.')).toThrow(/days of all this mess/);
    expect(said('Say what is wrong with the Halden.')).toThrow(/Halden/);
    expect(said('Say that it took 41 days.')).toThrow(/41/);
    expect(() => keep(e, { assetId, name: 'The Halden way' })).toThrow(/Halden/);
    said('Say what they threw out, and after how long.')();
    // Put right later without naming the file again.
    expect(() => keep(e, { structureId: e.project.ad.structures![0]!.id, summary: 'As Halden does it.' })).toThrow(/Halden/);
  });

  it('begins with the hook, which comes once', () => {
    const e = new Editor();
    expect(() => keep(e, { beats: beats.slice(1) })).toThrow(/hook/);
    expect(() => keep(e, { beats: [...beats, { role: 'hook', seconds: 2 }] })).toThrow(/hook/);
  });

  it('is removed like an idea, and its scripts stay', () => {
    const e = new Editor();
    const id = keep(e);
    e.run('add_script', { title: 'One', structureId: id, beats: [{ role: 'hook' }] });
    e.run('remove_ideas', { ids: [id] });
    expect(e.project.ad.structures).toEqual([]);
    expect(e.project.ad.scripts).toHaveLength(1);
  });

  it('only names shots that exist', () => {
    const known = new Set(SHOTS.map((s) => s.id));
    expect(Object.values(ROLE_CRAFT).flatMap((r) => r.shots).filter((id) => !known.has(id))).toEqual([]);
  });
});

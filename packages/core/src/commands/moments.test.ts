import { describe, expect, it } from 'vitest';
import type { Transcript } from '../types';
import { Editor } from './testing';

const LINES = ['How did it begin?', 'I had eleven pounds.', 'I told them the truth.', 'Nobody left.'];
/** One line every four seconds, half a second a word, with a laugh after the last one. */
const said: Transcript = {
  assetId: 'ast_wide', language: 'en', provider: 'test', reactions: [{ start: 13.4, end: 14.5 }],
  words: LINES.flatMap((line, l) => line.split(' ').map((text, i) => ({ text, start: l * 4 + i * 0.5, end: l * 4 + i * 0.5 + 0.4 }))),
};
const scores = { hook: 8, standalone: 6, payoff: 9, emotion: 5 };

function suggest(more: object = {}) {
  const e = new Editor({ transcripts: { ast_wide: said } });
  e.run('add_candidates', { assetId: 'ast_wide', candidates: [{ start: 4.2, end: 12.9, title: 'Eleven pounds', ...more }] });
  const moment = () => e.project.clip.candidates[0]!;
  return { e, moment, move: (to: object) => e.run('set_candidate', { candidateId: moment().id, ...to }) };
}

describe('a suggested moment', () => {
  it('begins with a sentence, ends after its laugh, and knows its first line', () => {
    expect(suggest().moment()).toMatchObject({ start: 4, end: 14.5, hookLine: 'I had eleven pounds.' });
  });

  it('opens on another line after its start was moved', () => {
    const { moment, move } = suggest();
    move({ start: 8 });
    expect(moment().hookLine).toBe('I told them the truth.');
    move({ start: 9.5 });
    expect(moment().hookLine).toBe('the truth.');
    move({ start: 0, hookLine: 'Mine' });
    expect(moment().hookLine).toBe('Mine');
  });

  it('forgets the marks about an end that has moved, and says so', () => {
    const { moment, move } = suggest({ scores, score: 72, why: 'Opens on a number.', warnings: ['Names a person.'] });
    move({ start: 8 });
    expect(moment()).toMatchObject({ scores: { payoff: 9, emotion: 5 }, score: 74, warnings: ['Its start was moved after this was written.', 'Names a person.'] });
    move({ end: 10.4 });
    expect(moment().scores).toEqual({ emotion: 5 });
    expect(moment().warnings).toEqual(['Its end was moved after this was written.', 'Its start was moved after this was written.', 'Names a person.']);
  });

  it('keeps them when no word came or went, or when it is judged again', () => {
    const { moment, move } = suggest({ scores, score: 72 });
    move({ start: 3.8, end: 13.2 });
    expect(moment()).toMatchObject({ scores, score: 72, warnings: [] });
    move({ start: 8, scores: { hook: 5 }, score: 50, why: 'Better.', warnings: [] });
    expect(moment()).toMatchObject({ scores: { hook: 5 }, score: 50, warnings: [] });
  });

  it('leaves a moment alone that nobody judged', () => {
    const { moment, move } = suggest({ why: 'You marked this one yourself.', score: 0 });
    move({ start: 8 });
    expect(moment()).toMatchObject({ why: 'You marked this one yourself.', score: 0, warnings: [] });
  });

  it('is where it was marked when nobody has listened to the recording, and becomes a clip without captions', () => {
    const e = new Editor();
    const { duration } = e.project.assets.ast_wide!;
    e.run('add_candidates', { assetId: 'ast_wide', candidates: [{ start: 4.2, end: 12.9, title: 'By hand' }] });
    const moment = () => e.project.clip.candidates[0]!;
    expect(moment()).toMatchObject({ start: 4.2, end: 12.9, hookLine: '' });
    e.run('set_candidate', { candidateId: moment().id, start: duration - 20, end: duration + 5 });
    expect(moment()).toMatchObject({ start: duration - 20, end: duration });
    expect(e.run('build_clips', { candidateIds: [moment().id] })).toMatchObject({ sequences: [{ name: 'By hand', seconds: expect.closeTo(20, 0) }] });
    expect(e.lastNotes).toContain('"By hand": no transcript, so no captions.');
  });

  it('is taken with all others that are no clip yet when nobody says which: the kept ones, or every suggestion', () => {
    const e = new Editor();
    e.run('add_candidates', { assetId: 'ast_wide', candidates: ['One', 'Two', 'Three', 'Four'].map((title, i) => ({ start: i * 10, end: i * 10 + 8, title })) });
    const [one, two, three, four] = e.project.clip.candidates.map((c) => c.id);
    const made = () => e.run<{ sequences: { name: string }[] }>('build_clips', {}).sequences.map((s) => s.name);
    e.run('set_candidate', { candidateId: one!, status: 'rejected' });
    e.run('set_candidate', { candidateId: three!, status: 'kept' });
    expect(made()).toEqual(['Three']);
    e.run('set_candidate', { candidateId: two!, status: 'suggested' });
    e.run('set_candidate', { candidateId: four!, status: 'suggested' });
    expect(made()).toEqual(['Two', 'Four']);
    expect(made).toThrow('There is no moment left that is no clip yet.');
  });

  it('gives its clip a name without the dots of a title that goes on', () => {
    const { e, moment } = suggest({ title: 'I had eleven pounds…' });
    e.run('build_clips', { candidateIds: [moment().id] });
    expect(e.seq.name).toBe('I had eleven pounds');
  });

  it('does not play a line twice that was the teaser and is the opening now', () => {
    const { moment, move } = suggest({ opening: { start: 8, end: 10.4 } });
    move({ start: 6 });
    expect(moment().opening).not.toBeNull();
    move({ start: 8 });
    expect(moment().opening).toBeNull();
  });
});

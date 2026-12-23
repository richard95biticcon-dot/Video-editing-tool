import { captionPreset, makeClip, type Clip } from '@cutroom/core';
import { expect, it, vi } from 'vitest';
import { asEdit, goOver, listed, namesIn, readSuggestion, roughCost, type Suggestion, type Wants } from './suggest';

const { ask } = vi.hoisted(() => ({ ask: vi.fn() }));
vi.mock('../../../ai/claude', () => ({ ask, material: (source: string, text: string) => `<${source}>${text}` }));

const caption = (id: string, text: string, start = 0): Clip => makeClip('caption', {
  id, start, duration: 45, name: text, caption: { words: text.split(' ').map((t, i) => ({ text: t, start: i * 0.3, end: i * 0.3 + 0.25, ref: `a:${i}` })), style: captionPreset('clean') },
});
const ALL: Wants = { correct: true, strong: true, emoji: true, shorter: true };
const clips = [caption('c1', 'we tested the hollow den pan'), caption('c2', 'and you know it is just so easy', 45)];
const change = (id: string, fields: object = {}) => ({ id, said: '', short: '', strong: [], emoji: '', why: '', ...fields });

it('lists captions with their numbers and what is known about them', () => {
  clips[0]!.caption!.words[3]!.unsure = true;
  clips[1]!.caption!.words[7]!.emphasis = true;
  expect(listed(clips, 7, 30)).toBe('7 (1.5 s; the transcriber was unsure about: hollow): we tested the hollow den pan\n8 (1.5 s; stands out: easy): and you know it is just so easy');
});

it('takes over what it was asked for, and only that', () => {
  const answer = change('1', { said: 'we tested the Halden pan', short: 'we tested the Halden', strong: ['Halden', 'banana'], emoji: '🍳', why: 'the name of the product' });
  expect(readSuggestion(answer, clips, ALL)).toMatchObject({ said: 'we tested the Halden pan', short: 'we tested the Halden', strong: ['Halden'], emoji: '🍳', why: 'the name of the product' });
  expect(readSuggestion(answer, clips, { ...ALL, shorter: false, emoji: false })).toMatchObject({ said: 'we tested the Halden pan', strong: ['Halden'] });
  // Without the correction there is no "Halden" that could stand out.
  expect(readSuggestion(answer, clips, { ...ALL, correct: false, shorter: false, emoji: false })).toBeNull();
});

it('drops answers that change nothing, are longer, or are about a caption that is not there', () => {
  expect(readSuggestion(change('2', { said: 'and you know  it is just so easy', short: 'and you know it is really just so very easy', strong: ['easy'], emoji: 'wow' }), clips, ALL)).toBeNull();
  expect(readSuggestion(change('9', { said: 'x' }), clips, ALL)).toBeNull();
  expect(readSuggestion({ id: 2 }, clips, ALL)).toBeNull();
});

it('writes a correction before the shorter wording, so that only the correction is remembered', () => {
  const both = readSuggestion(change('1', { said: 'we tested the Halden pan', short: 'tested the Halden pan', strong: ['Halden'] }), clips, ALL)!;
  const shorter = readSuggestion(change('2', { short: 'it is so easy' }), clips, ALL)!;
  expect(asEdit([both, shorter]).captions).toEqual([
    { clipId: 'c1', text: 'we tested the Halden pan' },
    { clipId: 'c1', text: 'tested the Halden pan', heard: false, strong: ['Halden'] },
    { clipId: 'c2', text: 'it is so easy', heard: false },
  ]);
});

it('knows the names of the project, and what a long video costs more', () => {
  const brand = { name: 'Halden', spellings: [{ heard: 'hollow den', write: 'Halden' }, { heard: 'shivonne', write: 'Siobhan' }] };
  const project = { brand, ad: { product: { name: 'Halden Pan', callIt: 'the pan' } }, people: { a: { name: 'Speaker 1' }, b: { name: 'Maya' } } };
  expect(namesIn(project as never)).toEqual(['Halden', 'Halden Pan', 'the pan', 'Siobhan', 'Maya']);
  expect(roughCost(60, undefined)).toBeLessThan(0.15);
  expect(roughCost(4000, undefined)).toBeGreaterThan(roughCost(60, undefined) * 25);
});

it('reads a long video in parts, and takes no answer about a caption that was only there to be read', async () => {
  const many = Array.from({ length: 230 }, (_, i) => caption(`c${i + 1}`, `caption number ${i + 1}`, i * 45));
  const prompts: string[] = [];
  ask.mockImplementation(async ({ prompt, onItems }: { prompt: string; onItems: (items: unknown[]) => void }) => {
    prompts.push(prompt);
    const [from, until] = /captions (\d+) to (\d+)/.exec(prompt)!.slice(1).map(Number);
    const captions = [change(String(from! - 1), { strong: ['number'] }), change(String(from), { strong: ['number'] }), change(String(until), { strong: ['number'] })];
    onItems(captions.slice(0, 2));
    return { captions };
  });
  const found = new Map<string, Suggestion>();
  await goOver({ clips: many, fps: 30, wants: { ...ALL, emoji: false }, names: ['Halden'], wish: 'The guest is Siobhan', signal: new AbortController().signal, onFound: (some) => some.forEach((s) => found.set(s.clip.id, s)) });
  expect(prompts).toHaveLength(3);
  expect(prompts[1]).toContain('The person says about it: The guest is Siobhan');
  expect(prompts[1]).toContain('Jobs: correct, strong words, shorter.');
  expect(prompts[1]).toMatch(/95 \(.*\n[^]*206 \(/);
  expect(prompts[1]).not.toMatch(/\n94 \(|\n207 \(/);
  expect([...found.keys()].sort()).toEqual(['c1', 'c100', 'c101', 'c200', 'c201', 'c230']);
});

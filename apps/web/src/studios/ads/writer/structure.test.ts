import { makeAsset, type Film, type TranscriptWord } from '@cutroom/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const [ask, assetSheet] = vi.hoisted(() => [vi.fn(), vi.fn()]);
vi.mock('../../../ai/claude', () => ({ ask, material: (source: string, text: string) => `<material from="${source}">${text}</material>` }));
vi.mock('@cutroom/engine', () => ({ assetSheet }));
vi.mock('../../../lib/api', () => ({ mediaUrl: (url: string) => url }));
vi.mock('../../../lib/base64', () => ({ toBase64: async () => 'cGljdHVyZQ==' }));
vi.mock('../../../ai/agent/looking', () => ({ grid: (count: number) => ({ columns: Math.min(4, count), cellWidth: 300 }) }));

const { askForStructure, momentsOf, readStructure } = await import('./structure');

const words: TranscriptWord[] = 'Stop scrubbing your pan. Eggs stick every single morning. This is the Halden pan. It weighs 1.4 kilos and costs $79. Tap below and try it at home.'
  .split(' ').map((text, i) => ({ text, start: i * 0.6, end: i * 0.6 + 0.5 }));
const film: Film = { seconds: 20, cuts: [2.4, 5.4, 9, 14], words, english: true };
const beat = { start: 0, role: 'hook' as const, name: 'A direct order', goal: 'Stops whoever does this every day.', voice: 'A short command, no greeting.', on_screen: 'Nothing.', shot_ids: ['hands-on-demo', 'made-up'] };
const reply = { name: 'Order, trouble, object', summary: 'The product only comes in once the trouble is plain.', beats: [beat, { ...beat, start: 2.3, role: 'problem' as const, name: 'The daily trouble' }, { ...beat, start: 12.9, role: 'cta' as const, name: 'The small step' }] };

beforeEach(() => {
  vi.clearAllMocks();
  ask.mockResolvedValue(reply);
  assetSheet.mockImplementation(async () => new Blob(['picture'], { type: 'image/jpeg' }));
});

describe('what Claude reads of the structure of an ad', () => {
  it('gives every beat its time, its shots and its words, and knows only shots of the list', () => {
    const { beats, name } = readStructure(reply, film);
    expect(name).toBe('Order, trouble, object');
    expect(beats.map(({ role, seconds, counted, shots }) => ({ role, seconds, ...counted, ids: shots }))).toEqual([
      { role: 'hook', seconds: 2.4, shots: 1, words: 4, ids: ['hands-on-demo'] }, { role: 'problem', seconds: 10.2, shots: 3, words: 17, ids: ['hands-on-demo'] }, { role: 'cta', seconds: 7.4, shots: 2, words: 7, ids: ['hands-on-demo'] },
    ]);
  });
  it('has one hook, which is the first beat', () => {
    const swapped = { ...reply, beats: [{ ...beat, start: 9, role: 'hook' as const }, { ...beat, start: 0.3, role: 'story' as const }] };
    expect(readStructure(swapped, film).beats.map((b) => b.role)).toEqual(['hook', 'turn']);
  });
  it('leaves out words, names and numbers of the ad', () => {
    const { beats, name, summary } = readStructure({
      name: 'The Halden test', summary: 'It says eggs stick every single morning, then sells.',
      beats: [{ ...beat, voice: 'Say "stop scrubbing your pan" first.', goal: 'Costs $79, said early.' }, { ...beat, start: 5, role: 'demo', name: 'Weigh it' }],
    }, film);
    expect(name).toBeUndefined();
    expect(summary).toBeUndefined();
    expect(beats[0]).toMatchObject({ name: 'A direct order', goal: '', vo: '', overlay: 'Nothing.' });
  });
});

describe('asking for it', () => {
  it('looks at the middle of every shot, or at sixteen moments when there are more', () => {
    expect(momentsOf(film).map((at) => Math.round(at * 10) / 10)).toEqual([1.2, 3.9, 7.2, 11.5, 17]);
    const many = momentsOf({ seconds: 32, cuts: Array.from({ length: 30 }, (_, i) => i + 1) });
    expect(many).toHaveLength(16);
    expect(many[0]).toBe(1);
  });
  it('sends pictures first, the cuts, and what is said as material', async () => {
    const asset = makeAsset({ id: 'ad', kind: 'video', name: 'ad.mp4', width: 1080, height: 1920, duration: 20 });
    await askForStructure(asset, { ...film, cuts: Array.from({ length: 9 }, (_, i) => 2 * i + 2) }, {});
    expect(assetSheet.mock.calls.map(([sheet]) => sheet.times.length)).toEqual([8, 2]);
    const { prompt, purpose } = ask.mock.calls[0]![0];
    expect(purpose).toBe('ads-structure');
    expect(prompt.map((block: { type: string }) => block.type)).toEqual(['image', 'image', 'text']);
    expect(prompt[2].text).toContain('cuts at 2.0, 4.0');
    expect(prompt[2].text).toMatch(/<material from="what is said in the ad">0\.0-2\.3: Stop scrubbing your pan\./);
  });
  it('says so when nobody speaks and nothing cuts', async () => {
    await askForStructure(makeAsset({ id: 'ad', kind: 'video', name: 'ad.mp4', width: 720, height: 1280, duration: 20 }), { seconds: 20, cuts: [], words: [], english: true }, {});
    expect(ask.mock.calls[0]![0].prompt[1].text).toContain('It is one shot without a cut.\n\nNobody speaks in it.');
  });
});

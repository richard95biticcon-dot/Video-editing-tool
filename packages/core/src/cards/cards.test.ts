import { describe, expect, it } from 'vitest';
import { Editor } from '../commands/testing';
import { emptyBrand } from '../defaults';
import { encodePeaks, decodePeaks, peakToByte, type Peaks } from '../peaks';
import type { CardContent, CardValue, Project } from '../types';
import { CARDS, cardFields, cardTemplate, cardTexts, chatAt, chatSeconds, checklistAt, countdownAt, givenBy, heardLevels, heardMedia, priceAt, readable, rewriteCard, searchAt, startValues } from './index';

const card = (template: string, fields: Record<string, CardValue> = {}): CardContent => ({ template, width: 0.8, fields: { ...startValues(cardTemplate(template)!.fields), ...fields } });
const seen = (template: string, fields: Record<string, CardValue> = {}) => cardFields(card(template, fields));

describe('the table of cards', () => {
  it('has starting texts that say what belongs there, and none that looks like something a person wrote', () => {
    const plain = /^(Reply to|now|Time left|Time is up|Step)?$/;
    for (const { id, fields } of CARDS) {
      for (const field of fields) {
        if (field.type !== 'text') continue;
        const start = String(startValues([field])[field.key]);
        expect(start.length, `${id}.${field.key}`).toBeLessThanOrEqual(field.max);
        for (const line of start.split('\n')) expect(plain.test(line) || /^([>*] )?\[[^\]]{2,40}\]( \d+%?)?$/.test(line), `${id}.${field.key}: ${line}`).toBe(true);
      }
    }
  });

  it('takes the colours, the font, the price and a real review from the project', () => {
    const { brand, ad } = new Editor().project;
    const given = givenBy({ brand: { ...brand, name: 'Halden', colors: ['#1a1a2e', '#fdf6ec', '#0f3460'], bodyFont: 'Poppins' }, ad: { ...ad, product: { ...ad.product, price: '€49', proof: [{ id: 'p', kind: 'testimonial', text: 'Kept its heat for hours.', source: 'Order 1042' }] } } });
    expect(given).toMatchObject({ light: '#fdf6ec', dark: '#1a1a2e', ground: '#fdf6ec' });
    const review = startValues(cardTemplate('review')!.fields, given);
    // A dark blue accent cannot be seen on the dark colour, so the light one is behind it.
    expect(review).toMatchObject({ text: 'Kept its heat for hours.', name: '', source: 'Order 1042', background: '#fdf6ec', ink: '#1a1a2e', accent: '#0f3460', font: 'Poppins' });
    const signed = givenBy({ brand, ad: { ...ad, product: { ...ad.product, proof: [{ id: 'p', kind: 'testimonial', text: 'Kept its heat for hours.', source: 'Priya' }] } } });
    expect(startValues(cardTemplate('review')!.fields, signed).name).toBe('Priya');
    expect(startValues(cardTemplate('review')!.fields, givenBy({ brand, ad })).name).toBe('[Their name]');
    expect(startValues(cardTemplate('price')!.fields, given).now).toBe('€49');
  });

  it('never puts text on a colour it cannot be read on', () => {
    const given = givenBy({ brand: { ...emptyBrand(), colors: ['#ffffff', '#f4efe6', '#ffd23f'] }, ad: new Editor().project.ad });
    expect(readable(given.light, given)).toBe('#101010');
    expect(readable(given.dark, given)).toBe('#101010');
  });

  it('reads a card that was saved before a field existed', () => {
    expect(cardFields({ template: 'countdown', width: 0.7, fields: { from: 3 } }).text('look')).toBe('ring');
    expect(cardFields({ template: 'from-the-future', width: 0.7, fields: {} }).text('text')).toBe('');
  });

  it('counts as said only what the card shows as it is set', () => {
    expect(cardTexts(card('countdown', { until: 'Friday' }))).toEqual(['Time left', 'Time is up']);
    expect(cardTexts(card('countdown', { until: 'Friday', look: 'date' }))).toEqual(['Friday', 'Time left']);
    expect(cardTexts(card('review', { text: 'Good', name: 'Mira', source: 'Order 7' }))).toEqual(['Good', 'Mira']);
  });

  it('rewrites what a card says and nothing else', () => {
    const next = rewriteCard(card('review', { text: 'Halden is great', source: 'Halden shop', font: 'Inter' }), (t) => t.replace('Halden', 'Haldén'));
    expect(next.fields).toMatchObject({ text: 'Haldén is great', source: 'Halden shop', font: 'Inter' });
  });
});

describe('what moves on a card', () => {
  it('counts down like a clock and stops at zero', () => {
    const card = seen('countdown', { from: 5 });
    const at = (frame: number) => countdownAt(card, (frame + 0.5) / 30);
    expect([0, 29, 30, 149, 150, 400].map((f) => at(f).left)).toEqual([5, 5, 4, 1, 0, 0]);
    expect(at(150).share).toBe(0);
  });

  it('lets a chat arrive message by message, with dots only before the other side writes', () => {
    const card = seen('chat', { messages: 'Hi\n\n> Hello\nDoes it work?', pace: 1 });
    expect(chatAt(card, 0)).toMatchObject({ arrived: [1, 0, 0], typing: null });
    expect(chatAt(card, 0.9).typing).toBe(null);
    expect(chatAt(card, 1.5)).toMatchObject({ arrived: [1, 1, 0], typing: { message: 2, shown: 0.5 } });
    expect(chatAt(card, 2)).toMatchObject({ arrived: [1, 1, 0], typing: { message: 2, shown: 1 } });
    expect(chatAt(card, 2.3)).toMatchObject({ arrived: [1, 1, 1], typing: null });
    expect(chatAt(seen('chat', { messages: 'Hi\nYou there?', pace: 1, typing: false }), 0.9).typing).toBe(null);
    expect(chatSeconds(card)).toBeGreaterThan(3);
  });

  it('types a search, then blinks and shows what it found', () => {
    const card = seen('search', { text: 'mug', speed: 10, results: 'one\ntwo' });
    expect([0, 0.45, 0.5, 0.7, 5].map((t) => searchAt(card, t).letters)).toEqual([0, 0, 1, 3, 3]);
    expect(searchAt(card, 0.55).cursor).toBe(true);
    expect(searchAt(card, 0.7 + 0.6).cursor).toBe(false);
    expect([searchAt(card, 0.7).results, searchAt(card, 2).results]).toEqual([0, 1]);
  });

  it('shows the only price at once and waits with a new one until the old one is struck', () => {
    expect(priceAt(seen('price', { was: '', now: '€9' }), 0)).toEqual({ struck: 0, landed: 1 });
    expect(priceAt(seen('price', { was: '€19', now: '€9' }), 0.6)).toEqual({ struck: 0.33, landed: 0 });
    expect(priceAt(seen('price', { was: '€19', now: '€9' }), 2)).toEqual({ struck: 1, landed: 1 });
  });

  it('is at rest once everything has happened, so that it is painted once', () => {
    const card = seen('checklist', { items: 'a\nb', pace: 0.5 });
    expect(checklistAt(card, 3.1)).toEqual(checklistAt(card, 9));
    expect(checklistAt(card, 0.7).ticked[1]).toBe(0);
  });
});

describe('what the sound wave hears', () => {
  /** A file that is silent except for one loud second. */
  const loudAt = (second: number, seconds: number, level = 0.5): Peaks => ({ sampleRate: 48_000, bucket: 480, data: Uint8Array.from({ length: seconds * 100 }, (_, i) => (Math.floor(i / 100) === second ? peakToByte(level) : 0)) });
  const peaks: Record<string, Peaks> = { ast_voice: loudAt(3, 6), ast_music: { sampleRate: 48_000, bucket: 480, data: new Uint8Array(3000).fill(peakToByte(0.9)) }, ast_wide: loudAt(1, 60, 0.1) };
  const levels = (project: Project, seconds: number[], what: 'voice' | 'all' = 'voice') =>
    heardLevels({ project, peaks: (asset) => peaks[asset.id] ?? null }, project.sequences[project.activeSequenceId]!, what, seconds.map((s) => s * 30), 0.04).map((v) => Math.round(v * 100) / 100);

  it('follows a voice after it was trimmed and moved', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_voice', at: 0 });
    expect(levels(e.project, [2.5, 3.5, 4.5])).toEqual([0, 1, 0]);
    e.run('trim_clip', { clipId, start: 2.5 });
    e.run('move_clips', { clipIds: [clipId], to: 10 });
    expect(levels(e.project, [3.5, 10.2, 11, 12])).toEqual([0, 0, 1, 0]);
    e.run('set_speed', { clipId, speed: 2 });
    expect(levels(e.project, [10.1, 10.5, 11])).toEqual([0, 1, 0]);
  });

  it('follows the volume, the fades and the mute buttons', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_voice', at: 0 });
    e.run('set_audio', { clipIds: [clipId], volume: -6 });
    expect(levels(e.project, [3.5])[0]).toBeCloseTo(0.5, 1);
    e.run('set_audio', { clipIds: [clipId], volume: 0, fadeOut: 5 });
    expect(levels(e.project, [3.5])[0]).toBeLessThan(0.75);
    e.run('set_track', { trackId: e.track('voice').id, muted: true });
    expect(levels(e.project, [3.5])).toEqual([0]);
  });

  it('shows what is heard in the place of a bleeped word', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_voice', at: 0 });
    const bleep = { on: true, sound: 'tone', mask: 'letters', words: [{ assetId: 'ast_voice', start: 3.2, end: 3.6, text: 'word' }] } as const;
    const heard = (change: object) => levels({ ...e.project, bleep: { ...bleep, words: [...bleep.words], ...change } }, [3.1, 3.4, 3.8]);
    expect([heard({}), heard({ sound: 'silence' }), heard({ on: false })]).toEqual([[1, 0.5, 1], [1, 0, 1], [1, 1, 1]]);
  });

  it('leaves music out for "voice", unless there is only music', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_music', at: 0, role: 'music' });
    expect(levels(e.project, [1])).toEqual([1]);
    e.run('add_clip', { assetId: 'ast_voice', at: 0 });
    expect(levels(e.project, [1, 3.5])).toEqual([0, 1]);
    // Everything together: music that makes way for the voice moves the bars less.
    e.run('set_audio', { clipIds: [e.track('voice').clips[0]!.id], volume: -30 });
    expect(levels(e.project, [1, 3.5], 'all')[0]).toBe(1);
  });

  it('hears what is inside a nested sequence', () => {
    const e = new Editor();
    const a = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 4 });
    e.run('nest_clips', { clipIds: [a.clipId] });
    expect(levels(e.project, [0.5, 1.5, 2.5])).toEqual([0, 1, 0]);
    expect(heardMedia(e.project, e.seq).map((x) => x.id)).toEqual(['ast_wide']);
  });

  it('reads the same from a waveform file', () => {
    expect(decodePeaks(encodePeaks(peaks.ast_voice!)).data).toEqual(peaks.ast_voice!.data);
  });
});

import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { findIn, passagesOf, passagesSaid, type Passage } from './contents';
import { emptyProduct } from './defaults';
import type { TranscriptWord } from './types';

const spoken = (text: string): TranscriptWord[] => text.split(' ').map((word, i) => ({ text: word, start: i * 0.4, end: i * 0.4 + 0.3 }));
const say = (e: Editor, text: string): Passage[] => passagesSaid(e.project, { assetId: 'ast_voice', language: 'en', provider: 'test', words: spoken(text) });

describe('finding a project by what is in it', () => {
  it('knows its videos, files, titles, product, notes and ideas, and says where the words are', () => {
    const e = new Editor();
    e.run('add_text', { text: 'Cold for *24 hours*', at: 0, duration: 2 });
    e.project = { ...e.project, ad: { ...e.project.ad, product: { ...emptyProduct(), name: 'Halden bottle', benefits: ['Fits every cup holder'] }, hooks: [{ verbal: 'My coffee was still hot', onScreen: '' }] as never } };
    const passages = passagesOf(e.project);
    const look = (query: string) => findIn(passages, query)?.[0];
    expect(look('24 hours')).toEqual({ where: 'title', text: 'Cold for 24 hours' });
    expect(look('cup holder')?.where).toBe('product');
    expect(look('coffee hot')?.where).toBe('idea');
    expect(look(e.project.assets.ast_wide!.name)?.where).toBe('file');
    expect(look('teapot')).toBeUndefined();
    expect(findIn(passages, '  ')).toBeNull();
  });

  it('does not mind capitals, accents and half words', () => {
    const passages: Passage[] = [{ where: 'file', text: 'Café_Tour-final.mov', plain: 'cafe_tour-final.mov' }];
    for (const query of ['cafe', 'CAFÉ tour', 'fin', 'to']) expect(findIn(passages, query)).toHaveLength(1);
    // Two letters only at the beginning of a word: "in" is in "final", and in everything else.
    expect(findIn(passages, 'in')).toBeNull();
  });

  it('finds what is said, with corrected names, only when the words belong together', () => {
    const e = new Editor();
    e.project = { ...e.project, fixes: { 'ast_voice:3': 'Halden' } };
    const said = say(e, 'We tested the Holden bottle. Nobody liked sourdough in the end.');
    expect(findIn(said, 'halden bottle')).toEqual([{ where: 'said', text: 'We tested the Halden bottle.' }]);
    expect(findIn(said, 'halden sourdough')).toBeNull();
    // One of the words is in the name of the project already.
    expect(findIn(said, 'halden sourdough', { known: 'Halden spring ads' })).toEqual([{ where: 'said', text: 'Nobody liked sourdough in the end.' }]);
    expect(findIn(said, 'spring', { known: 'Halden spring ads' })).toEqual([]);
  });

  it('puts words together that are written in different places', () => {
    const passages: Passage[] = [{ where: 'file', text: 'flask.mov', plain: 'flask.mov' }, { where: 'product', text: 'Osmo', plain: 'osmo' }];
    expect(findIn(passages, 'osmo flask')).toHaveLength(2);
    expect(findIn(passages, 'osmo kettle')).toBeNull();
  });

  it('says each place once, also when the same recording is there twice', () => {
    const said = say(new Editor(), 'Nobody liked sourdough in the end.');
    expect(findIn([...said, ...said, { where: 'title', text: 'Sourdough', plain: 'sourdough' }], 'sourdough')?.map((f) => f.where)).toEqual(['said', 'title']);
  });

  it('shows the words around the first one that was looked for', () => {
    const long = `${'before '.repeat(40)}the KETTLE whistled ${'after '.repeat(40)}`.trim();
    const { text } = findIn([{ where: 'note', text: long, plain: long.toLowerCase() }], 'kettle')![0]!;
    expect(text).toMatch(/^… before .*the KETTLE whistled .*after …$/);
    expect(text.length).toBeLessThan(100);
  });
});

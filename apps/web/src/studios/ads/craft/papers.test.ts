import { emptyBrand, FONTS } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { blocksOf } from '../../../lib/docs';
import { kindOf, namesIn, pricesIn, readTogether, type Paper } from './papers';

const paper = (name: string, text: string): Paper => ({ name, written: { text, blocks: blocksOf(text) } });
const BRIEF = paper('Brief spring.docx', `# Halden: April campaign
Client: Halden Bottles. Contact: Mia. First round due Friday.
# What we sell
A steel bottle of 500 ml. Cold for 24 hours, no plastic, not heavy. One costs 29.00, two cost 49.00.
# Who it is for
Commuters who forget their cup.
# What the ads should say
- It fits every bike.
# Offer
Free engraving until 30 April. The date has to be on the last picture.
# What we need
Ad\tHook\tFormats
A\tMy third bottle this year\t9:16
B\tOne quiet ad per colour (3)\t1:1
# Please do not
- Do not say that it keeps tea "boiling".
- No exclamation marks in titles.
# Has to be in
The logo at the end. File names: HAL_<ad>_<format>_v1.`);
const GUIDE = paper('Halden brand guide.pdf', `Brand guide
# Colours
Pine #1F3A34 – backgrounds
Straw #E8D9B5 – text on pine
Rust #D8562A – the button
# Type
Headlines: Poppins SemiBold, never all capitals. Captions: Poppins, white on a pine box.
# Voice
Like a colleague. Do not say: premium, eco, guilt-free. No exclamation marks.
# Logo
Never on a photo.`);
const PRICES = paper('Bottles.xlsx', 'Price list, valid from 1 April\n\nColour\tPrice bottle\tPrice set of 2\tLink\nPine\t$29.00\t$49.00\thttps://halden.example/pine\nRust\t$32.00\t$49.00\thttps://halden.example/rust');
const ACCOUNT = paper('Export March.csv', 'Campaign Name\tAd Set Name\tAd Name\tTitle\tBody\nSpring\tWomen\tOld one\tHalf price\tOnly today!');
const NOTES = paper('Notes from Mia.txt', 'Hi, this is going well! A few things:\n\n1. Ad B: please start right with "My third".\n2. In all ads: the set is 52.00 now, please take that sentence out.\n3. Logo a bit larger.');

const all = readTogether([ACCOUNT, BRIEF, GUIDE, PRICES, NOTES], FONTS, emptyBrand().colors)!;
const fact = (field: string) => all.facts.filter((f) => f.field === field).map((f) => [f.text, f.paper, f.on]);
const rules = (about: string) => all.rules.filter((r) => r.about === about).map((r) => r.text);

describe('the papers of a folder', () => {
  it('are told apart by what is in them', () => {
    expect(all.papers.map((p) => p.as)).toEqual(['account', 'brief', 'guide', 'prices', 'notes']);
    expect(kindOf(paper('Reviews.docx', '“Still hot at four.”\n\n“My son lost it twice.”'))).toBe('other');
    // A brief that wants its videos changed later is still a brief.
    expect(kindOf(paper('Halden.docx', 'Audience:\nCommuters\n\nBenefits:\nCold for a day\n\nFormats:\nIn all videos the logo should be at the end. Please make video 2 shorter.'))).toBe('brief');
  });

  it('give the facts of the brief, with the prices of the price list first', () => {
    expect(fact('name')).toEqual([['Halden Bottles', 'Brief spring.docx', true]]);
    expect(fact('price')).toEqual([['From $29 per bottle, $49 per set of 2', 'Bottles.xlsx', true], ['One costs 29.00, two cost 49.00', 'Brief spring.docx', false]]);
    expect(fact('offer')).toEqual([['Free engraving until 30 April', 'Brief spring.docx', true]]);
    expect(fact('description')).toEqual([['A steel bottle of 500 ml. Cold for 24 hours, no plastic, not heavy.', 'Brief spring.docx', true]]);
    expect(fact('features').map(([text]) => text)).toEqual(['Cold for 24 hours', 'No plastic', 'Not heavy']);
    expect(all.people.map((p) => p.name)).toEqual(['Commuters who forget their cup']);
  });

  it('take nothing from what is about ads and not about the product', () => {
    const said = JSON.stringify([all.facts, all.rules]);
    for (const words of ['Half price', 'My third"', '52.00', 'due Friday']) expect(said).not.toContain(words);
  });

  it('give the brand kit its look, its words and its rules', () => {
    expect(all.shop).toEqual({
      kit: { name: 'Halden Bottles', website: 'halden.example', colors: ['#e8d9b5', '#1f3a34', '#d8562a'], headingFont: 'Poppins', headingWeight: 600 }, instead: null,
      captions: { said: 'Poppins, white on a pine box', preset: 'broadcast', style: { font: 'Poppins', fill: '#ffffff', activeColor: '#ffffff', box: { color: '#1f3a34' } } },
    });
    expect(rules('avoid')).toEqual(['premium', 'eco', 'guilt-free', 'boiling']);
    expect(rules('tone')).toEqual(['Like a colleague.']);
    expect(rules('rule')).toEqual([
      'Headlines: Poppins SemiBold, never all capitals.', 'No exclamation marks.', 'Logo: never on a photo.', 'Offer: the date has to be on the last picture.', 'Do not say that it keeps tea "boiling".',
      'Has to be in every video: the logo at the end.', 'Colours: Pine for backgrounds; Straw for text on pine; Rust for the button.',
    ]);
  });

  it('give the ads their openings and the files their names', () => {
    expect(all.rules.filter((r) => r.about === 'hook').map((r) => [r.text, r.on])).toEqual([['My third bottle this year', true], ['One quiet ad per colour (3)', false]]);
    expect(rules('names')).toEqual(['HAL_{sequence}_{shape}_v1']);
  });

  it('are read the way a page is when none of them is of a known kind', () => {
    expect(readTogether([paper('Page.txt', 'Halden bottle\n\nKeeps water cold for 24 hours.')], FONTS, [])).toBeNull();
    // Alone, a paper need not say which one it is.
    expect(readTogether([BRIEF], FONTS, [])!.facts[0]).not.toHaveProperty('paper');
  });
});

it('reads prices however a table writes them', () => {
  expect(pricesIn([['Name', 'Price'], ['Pan', '$59'], ['Pot', '$59']])).toBe('$59');
  expect(pricesIn([['Name', 'Old price', 'Price (EUR)'], ['Pan', '70', '59,90'], ['Pot', '60', '49,90']])).toBe('From 49,90 EUR');
  expect(pricesIn([['Name', 'Price per kg'], ['Rice', '3.20']])).toBe('3.20 per kg');
  expect(pricesIn([['Name', 'Wholesale price'], ['Rice', '3.20']])).toBeNull();
  expect(pricesIn([['Ad', 'Hook'], ['A', 'Why this price?']])).toBeNull();
});

it('turns the names a client wants for the files into a pattern', () => {
  expect(namesIn('Please name the files [Campaign]-[Video title]-[size].mp4')).toBe('{project}-{sequence}-{size}');
  expect(namesIn('File naming: HAL_{concept}_{ratio}_{language}')).toBe('HAL_{sequence}_{shape}_language');
  expect(namesIn('File names: HAL_<format>')).toBeNull();
  expect(namesIn('The file name is up to you.')).toBeNull();
});

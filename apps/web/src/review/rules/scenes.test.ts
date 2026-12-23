import { READY_SCENES, allClips, sceneParts, type CommandInput } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { ruleOf } from '../finding';
import { Film } from '../testing';

const RULES = ['unfilled', 'under-buttons', 'off-frame', 'on-captions', 'too-short', 'too-small', 'contrast', 'on-words'];
type Shape = '9:16' | '1:1' | '16:9';
type Elements = CommandInput<'add_scene'>['elements'];

const over = (aspect: Shape = '9:16'): Film => {
  const film = new Film();
  film.run('set_sequence', { aspect });
  film.run('add_clip', { assetId: 'broll', at: 0, duration: 12 });
  return film;
};
const ready = (film: Film, scene: string, more: Partial<CommandInput<'add_ready_scene'>> = {}): string =>
  film.run('add_ready_scene', { scene, at: 1, ...(scene === 'features' ? { pictures: { Product: 'still' } } : {}), ...more }).clipId as string;
const own = (film: Film, elements: Elements, more: object = {}): string => film.run('add_scene', { name: 'Offer', at: 1, elements, ...more }).clipId as string;
const clip = (film: Film, id: string) => allClips(film.seq).find((c) => c.clip.id === id)!.clip;
const found = (film: Film) => film.check().filter((f) => RULES.includes(ruleOf(f)));
const pieces = (film: Film, id: string) => sceneParts(film.project.sequences[clip(film, id).sequenceId!]!);

const WORDS = { name: { Name: 'Mira Halden', Role: 'Cook in Bergen' }, quote: { Quote: 'I gave mine away and then I *missed* it', 'Who said it': 'A reader' } };

describe('ready scenes', () => {
  it.each(READY_SCENES.map((s) => [s.id]))('a new "%s" passes in every shape, apart from its blanks', (id) => {
    for (const aspect of ['9:16', '1:1', '16:9'] as const) {
      for (const captions of [false, true]) {
        const film = over(aspect);
        if (captions) film.run('write_captions', { lines: [{ text: 'Nothing sticks to it', start: 0, end: 12 }] });
        ready(film, id);
        expect(found(film).map(ruleOf), `${aspect}${captions ? ' with captions' : ''}`).toEqual(['unfilled']);
      }
    }
  });

  it('ask for what is still blank, all of it at once', () => {
    const film = over();
    const id = ready(film, 'features');
    expect(film.found('unfilled')).toMatchObject([{ severity: 'problem', clipIds: [id], detail: '"Three features" still says "[Feature 1]", "[Feature 2]" and "[Feature 3]". Fill them in, or take them out.' }]);
    film.run('fill_scene', { clipId: id, words: { 'Feature 1': 'Half the weight', 'Feature 2': '', 'Feature 3': '' } });
    expect(found(film)).toEqual([]);
  });

  it('are moved out from under the buttons when somebody moved them there', () => {
    const film = over();
    const id = ready(film, 'name', { words: WORDS.name });
    film.run('set_clip', { clipIds: [id], y: 0.35 });
    expect(film.found('under-buttons')).toMatchObject([{ clipIds: [id], fix: { label: 'Move it up' } }]);
    expect(film.found('under-buttons')[0]!.detail).toContain('on "Name and role" is too low. Meta and TikTok draw the caption and buttons there');
    expect(film.fix('under-buttons')).toEqual([]);
    expect(found(film)).toEqual([]);
  });

  it('are laid out again when captions come to lie on them', () => {
    const film = over();
    const id = ready(film, 'name', { words: WORDS.name });
    film.run('write_captions', { lines: [{ text: 'Nothing sticks to it any more', start: 0, end: 12 }] });
    film.run('set_caption_style', { style: { y: pieces(film, id).get('Name')!.clip.transform.y } });
    expect(film.found('on-captions')).toMatchObject([{ clipIds: [id], fix: { label: 'Lay it out again' } }]);
    expect(film.fix('on-captions')).toEqual([]);
    expect(found(film)).toEqual([]);
  });

  it('have to stay until all of it was read', () => {
    const film = over();
    const id = ready(film, 'quote', { words: WORDS.quote });
    film.run('trim_clip', { clipId: id, end: 2.5 });
    expect(film.found('too-short')).toMatchObject([{ clipIds: [id], at: 1, fix: { label: 'Show it longer' } }]);
    expect(film.fix('too-short')).toEqual([]);
    // Cut in two, the rest of it comes in the other half.
    film.run('split_clip', { at: 2, clipIds: [id] });
    expect(film.found('too-short')).toEqual([]);
  });

  it('say so when more was written than there is room for', () => {
    const film = over('16:9');
    const id = ready(film, 'ladder', { words: { First: 'In the shops', 'First price': '$90', Second: 'Usually', 'Second price': '$79', Last: 'Today', 'Last price': '$59' } });
    expect(film.found('too-small')).toEqual([]);
    film.run('fill_scene', { clipId: id, words: { First: 'What you would pay for it in the shops around here at the moment' } });
    const [small] = film.found('too-small');
    if (small) expect(small.detail).toContain('on "Price ladder" would be hard to read on a phone. Fewer words come out larger.');
    film.run('set_clip', { clipIds: [id], scale: 0.3 });
    expect(film.found('too-small')).toMatchObject([{ severity: 'problem', clipIds: [id] }]);
  });

  it('are read like titles', () => {
    const film = over();
    const id = ready(film, 'quote', { words: { Quote: 'It cures diabetes', 'Who said it': 'A reader' } });
    expect(film.found('claim')).toMatchObject([{ clipIds: [id] }]);
  });

  it('get a misspelled name mended where it stands, together with the titles', () => {
    const film = over();
    film.run('set_brand', { name: 'Halden' });
    const id = ready(film, 'band', { words: { Words: 'Haldan pans • 20% off' } });
    film.run('add_text', { text: 'Made by Haldan', at: 7, duration: 3 });
    expect(film.found('misspelled')).toHaveLength(1);
    expect(film.found('misspelled')[0]!.detail).toContain('in 2 places');
    expect(film.fix('misspelled')).toEqual([]);
    expect(pieces(film, id).get('Words')!.clip.text!.text).toMatch(/^Halden pans • 20% off • Halden pans/);
  });

  it('are no films when their own timeline is open', () => {
    const film = over();
    const id = ready(film, 'chapter', { words: { Title: 'What it costs' } });
    expect(film.check(clip(film, id).sequenceId!)).toEqual([]);
  });
});

describe('scenes of any kind', () => {
  const PANEL = { name: 'Panel', shape: 'rect', y: -0.05, width: 0.8, height: 0.2, fill: '#101820' } as const;

  it('keep their words in the frame and off the buttons', () => {
    const film = over();
    const id = own(film, [{ name: 'Out', text: 'Half the weight of iron', x: 0.45, y: 0 }]);
    expect(film.found('off-frame')).toMatchObject([{ clipIds: [id] }]);
    const low = own(film, [{ name: 'Low', text: 'Half the weight', y: 0.42 }], { at: 7, duration: 3 });
    expect(film.found('under-buttons')).toMatchObject([{ at: 7, clipIds: [low], fix: { label: 'Move it up' } }]);
    expect(film.fix('under-buttons')).toEqual([]);
  });

  it('may let a line run across the picture', () => {
    const film = over();
    own(film, [{ name: 'Band', text: 'Half the weight • Half the weight • Half the weight • Half the weight', width: 3, moves: [{ of: 'x', keys: [{ t: 0, v: 0.6 }, { t: 5, v: -0.6 }] }] }]);
    expect(found(film)).toEqual([]);
  });

  it('leave their words up long enough to be read', () => {
    const film = over();
    const id = own(film, [{ name: 'Fast', text: 'It heats up in one minute and nothing ever sticks', y: -0.1, at: 1, until: 1.6 }, { name: 'Stays', text: 'Halden', y: 0.05 }]);
    expect(film.found('too-short')).toMatchObject([{ at: 2, clipIds: [id] }]);
    expect(film.found('too-short')[0]!.detail).toContain('has 10 words and stays for 0.6 seconds');
  });

  it('write in a colour that can be told from the shape behind', () => {
    const film = over();
    const open = film.seq.id;
    own(film, [PANEL, { name: 'Dark', text: 'Hard to see', y: -0.05, style: { fill: '#1a2430' } }]);
    expect(film.found('contrast')).toMatchObject([{ severity: 'problem', fix: { label: 'Make it white' } }]);
    expect(film.fix('contrast')).toEqual([]);
    expect(film.seq.id).toBe(open);
    expect(found(film)).toEqual([]);
  });

  it('are told everything that is wrong at once, and mended at once where that is possible', () => {
    const film = over();
    const dark = { size: 30, fill: '#1a2430' };
    own(film, [PANEL, { name: 'One', text: 'Hard to see', y: -0.1, style: dark }, { name: 'Two', text: 'Hard to find', y: 0, style: dark }, { name: 'Three', text: 'Over there', x: 0.48, y: -0.2 }, { name: 'Four', text: 'And here', x: -0.48, y: -0.2 }]);
    const about = Object.fromEntries(found(film).map((f) => [ruleOf(f), f.detail]));
    expect(about['too-small']).toBe('"Hard to see" on "Offer" would be hard to read on a phone. Make it larger. The same goes for "Hard to find".');
    expect(about['off-frame']).toMatch(/^Part of "Over there" .* The same goes for "And here"\.$/);
    expect(film.found('contrast')).toMatchObject([{ fix: { label: 'Change their colours' } }]);
    expect(film.fix('contrast')).toEqual([]);
  });
});

describe('words on words', () => {
  const title = (film: Film, text: string, fields: object = {}) => film.run('add_text', { text, at: 1, duration: 4, y: 0, ...fields }).clipId as string;

  it('finds two titles in one place, but not one after the other or one below the other', () => {
    const film = over();
    const [first, second] = [title(film, 'Half the weight'), title(film, 'Twice the heat', { at: 3 })];
    expect(film.found('on-words')).toMatchObject([{ severity: 'problem', at: 3, clipIds: [second, first], title: 'Two texts lie on each other' }]);
    film.run('set_clip', { clipIds: [second], y: 0.12 });
    expect(film.found('on-words')).toEqual([]);
    film.run('set_clip', { clipIds: [second], y: 0 });
    film.run('trim_clip', { clipId: first, end: 3.2 });
    expect(film.found('on-words')).toEqual([]);
  });

  it('finds them on one scene, and between a scene and a title', () => {
    const film = over();
    const id = own(film, [{ name: 'One', text: 'Half the weight', y: 0 }, { name: 'Two', text: 'Twice the heat', y: 0.01 }]);
    expect(film.found('on-words')).toMatchObject([{ clipIds: [id], detail: '"Half the weight" and "Twice the heat" on "Offer" are in the same place at the same time. Move one of them, or let one go before the other comes.' }]);
    film.run('change_scene', { clipId: id, elements: [{ name: 'Three', text: 'Made in Bergen', y: -0.2 }, { name: 'Four', text: 'Since 1987', y: -0.2 }] });
    expect(film.found('on-words')).toHaveLength(1);
    expect(film.found('on-words')[0]!.detail).toContain('The same goes for "Made in Bergen" with "Since 1987".');
    const other = over();
    const below = title(other, 'Stop scrubbing', { y: -0.05 });
    const name = ready(other, 'name', { words: WORDS.name });
    other.run('set_clip', { clipIds: [below], y: pieces(other, name).get('Name')!.clip.transform.y });
    expect(other.found('on-words')).toMatchObject([{ clipIds: [name, below] }]);
  });

  it('does not mind what is hidden under a full card, or a sticker that was stuck on', () => {
    const film = over();
    title(film, 'Half the weight', { y: -0.1 });
    ready(film, 'chapter', { words: { Title: 'What it costs' } });
    expect(film.found('on-words')).toEqual([]);
    const other = over();
    title(other, 'Half the weight', { y: -0.1 });
    other.run('add_sticker', { sticker: 'seal', at: 1, duration: 3, y: -0.1, words: 'New' });
    expect(other.found('on-words')).toEqual([]);
  });
});

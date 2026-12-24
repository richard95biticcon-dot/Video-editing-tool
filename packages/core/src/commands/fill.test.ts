import { describe, expect, it } from 'vitest';
import { roughBox } from '../boxes';
import { colorNamed, fieldsOf, isAddress, isColor, paintOf, patternAfter, pictureLike, pictureNamed, spokenValues } from '../fill';
import { undo } from '../history';
import { checkSequence } from '../timeline';
import type { Sequence } from '../types';
import { Editor } from './testing';

/** A small ad for one lamp: a picture that changes, a name, a price, and a line without a field. */
function template() {
  const e = new Editor();
  for (const [id, name] of [['ast_a', 'halden-28.jpg'], ['ast_b', 'Lumen 40.png']] as const) e.run('add_assets', { assets: [{ ...e.project.assets.ast_still!, id, name }] });
  const picture = e.run('add_clip', { assetId: 'ast_still', at: 0, duration: 4 }).clipId;
  const name = e.run('add_text', { text: 'Meet the *{Name}*', at: 0, duration: 2 }).clipId;
  const price = e.run('add_text', { text: 'Only {price} until Sunday', at: 2, duration: 2 }).clipId;
  e.run('add_text', { text: 'Free delivery', at: 1, duration: 2 });
  e.run('set_column', { clipIds: [picture], column: 'Photo' });
  e.run('set_sequence', { name: 'Lamp', posts: { instagram: { title: '', text: 'The {name} is here.\nOnly {price}.' } } });
  const original = e.seq.id;
  const seq = (id: string) => e.project.sequences[id]!;
  return { e, original, picture, name, price, seq };
}

type Made = { sequences: { sequenceId: string; name: string; gaps?: string[] }[] };
const texts = (seq: Sequence) => seq.tracks.flatMap((t) => t.clips).filter((c) => c.text).sort((a, b) => a.start - b.start).map((c) => c.text!.text);
const pictures = (seq: Sequence) => seq.tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'image' || c.kind === 'video').map((c) => c.assetId);

describe('what a table can fill', () => {
  it('is found in texts, graphics, the name and the text for the post, once for each name', () => {
    const { e, picture, name, price, original, seq } = template();
    expect(fieldsOf(seq(original))).toEqual([
      { name: 'Photo', kind: 'picture', clipIds: [picture] },
      { name: 'Name', kind: 'text', clipIds: [name] },
      { name: 'price', kind: 'text', clipIds: [price] },
    ]);
    const { clipId } = e.run('add_card', { template: 'review', at: 0, fields: { text: 'I love my {name}. {person} too.' } });
    e.run('set_sequence', { name: 'Lamp in {city}' });
    const fields = fieldsOf(seq(original));
    expect(fields.map((f) => f.name)).toEqual(['Photo', 'Name', 'person', 'price', 'city']);
    expect(fields.find((f) => f.name === 'Name')!.clipIds).toEqual([name, clipId]);
    expect(fields.at(-1)!.clipIds).toEqual([]);
  });

  it('leaves braces alone that hold nothing or a whole paragraph', () => {
    const e = new Editor();
    e.run('add_text', { text: 'Smile {} { } {\n}', at: 0 });
    expect(fieldsOf(e.seq)).toEqual([]);
  });
});

describe('one timeline per row', () => {
  const rows = [{ name: 'Halden 28', Price: '$79', 'photo': 'halden-28' }, { name: 'Lumen 40', Price: 120, photo: 'lumen 40.png' }];

  it('fills texts, pictures and the text for the post, and leaves the original and everything else as it is', () => {
    const { e, original, seq } = template();
    const before = seq(original);
    const count = Object.keys(e.project.sequences).length;
    const { sequences } = e.run<Made>('fill_table', { rows });
    expect(sequences.map((s) => s.name)).toEqual(['Lamp · Halden 28', 'Lamp · Lumen 40']);
    const [first, second] = sequences.map((s) => seq(s.sequenceId)) as [Sequence, Sequence];
    expect(texts(first)).toEqual(['Meet the *Halden 28*', 'Free delivery', 'Only $79 until Sunday']);
    expect(texts(second)).toEqual(['Meet the *Lumen 40*', 'Free delivery', 'Only 120 until Sunday']);
    expect([pictures(first), pictures(second)]).toEqual([['ast_a'], ['ast_b']]);
    expect(first.posts!.instagram!.text).toBe('The Halden 28 is here.\nOnly $79.');
    expect(first).toMatchObject({ madeFrom: original, row: { Photo: 'halden-28', Name: 'Halden 28', price: '$79' } });
    expect(seq(original)).toBe(before);
    expect(e.project.activeSequenceId).toBe(original);
    for (const s of sequences) expect(checkSequence(seq(s.sequenceId), e.project)).toEqual([]);
    expect(Object.keys(undo(e.project, e.history)!.project.sequences)).toHaveLength(count);
  });

  it('matches columns by hand, and says which one it misses', () => {
    const { e, seq } = template();
    const odd = [{ Title: 'Halden 28', Cost: '$79', Image: 'halden-28.jpg' }];
    expect(() => e.run('fill_table', { rows: odd })).toThrow('There is no column for {Photo}.');
    const { sequences } = e.run<Made>('fill_table', { rows: odd, columns: { photo: 'Image', NAME: 'Title', price: 'Cost' }, name: '{name} for {Cost}' });
    expect(sequences[0]!.name).toBe('Halden 28 for $79');
    expect(texts(seq(sequences[0]!.sequenceId))).toContain('Only $79 until Sunday');
    // On purpose without a price.
    const { sequences: bare } = e.run<Made>('fill_table', { rows: odd, columns: { photo: 'Image', name: 'Title', price: '' } });
    expect(texts(seq(bare[0]!.sequenceId))).toEqual(['Meet the *Halden 28*', 'Free delivery']);
  });

  it('leaves out what has no value instead of showing half a sentence, and says so for every row', () => {
    const { e, seq } = template();
    const { sequences } = e.run<Made>('fill_table', { rows: [rows[0], { name: 'Plain', Price: ' ', photo: '' }, { name: '', Price: '', photo: '' }] });
    expect(sequences).toHaveLength(2);
    expect(texts(seq(sequences[1]!.sequenceId))).toEqual(['Meet the *Plain*', 'Free delivery']);
    expect(pictures(seq(sequences[1]!.sequenceId))).toEqual(['ast_still']);
    expect(seq(sequences[1]!.sequenceId).posts!.instagram!.text).toBe('The Plain is here.');
    expect(e.lastNotes).toEqual([
      'Row 2 has no price, so "Only {price} until Sunday" is left out.',
      'Row 2 has no Photo, so the picture of the original stays.',
      'Row 2 has no price, so the text for the post is shorter.',
      'Row 3 has nothing that goes into this one, so it was left out.',
    ]);
  });

  it('refuses a picture nobody knows, too many rows, an empty table and an original without fields, and makes nothing then', () => {
    const { e } = template();
    const before = e.project;
    expect(() => e.run('fill_table', { rows: [rows[0], { ...rows[1]!, photo: 'nowhere.jpg' }] })).toThrow('Row 2: There is no picture "nowhere.jpg" in the library.');
    expect(() => e.run('fill_table', { rows: Array.from({ length: 61 }, () => rows[0]) })).toThrow(/61 timelines at once/);
    expect(() => e.run('fill_table', { rows: [{ name: '', Price: '', photo: '' }] })).toThrow(/No row of the table has anything/);
    expect(e.project).toBe(before);
    expect(() => new Editor().run('fill_table', { rows })).toThrow(/can be filled in/);
  });

  it('gives rows with the same name different ones, and keeps asterisks of a value from colouring the text', () => {
    const { e, seq } = template();
    const { sequences } = e.run<Made>('fill_table', { rows: [{ ...rows[0]!, name: 'A*B*' }, { ...rows[0]!, name: 'A*B*' }] });
    expect(sequences.map((s) => s.name)).toEqual(['Lamp · AB', 'Lamp · AB 2']);
    expect(texts(seq(sequences[0]!.sequenceId))[0]).toBe('Meet the *AB*');
  });

  it('fills locked tracks of a copy too, and leaves them locked', () => {
    const { e, seq } = template();
    for (const track of e.seq.tracks) e.run('set_track', { trackId: track.id, locked: true, aiLocked: true });
    const { sequences } = e.run<Made>('fill_table', { rows }, { actor: 'ai' });
    const copy = seq(sequences[0]!.sequenceId);
    expect(pictures(copy)).toEqual(['ast_a']);
    expect(copy.tracks.every((t) => t.locked && t.aiLocked)).toBe(true);
  });

  it('lets a later change of the original into every copy, each with its own row', () => {
    const { e, original, name, seq } = template();
    const { sequences } = e.run<Made>('fill_table', { rows });
    e.run('set_sequence', { sequenceId: sequences[0]!.sequenceId, name: 'Halden, final' });
    e.run('set_text', { clipIds: [name], text: 'Say hello to {name}' });
    e.run('delete_clips', { clipIds: [e.seq.tracks.flatMap((t) => t.clips).find((c) => c.text?.text === 'Free delivery')!.id] });
    e.run('update_versions', { from: original, to: sequences.map((s) => s.sequenceId), part: 'all' });
    expect(texts(seq(sequences[0]!.sequenceId))).toEqual(['Say hello to Halden 28', 'Only $79 until Sunday']);
    expect(texts(seq(sequences[1]!.sequenceId))).toEqual(['Say hello to Lumen 40', 'Only 120 until Sunday']);
    expect(pictures(seq(sequences[1]!.sequenceId))).toEqual(['ast_b']);
    expect(seq(sequences[0]!.sequenceId)).toMatchObject({ name: 'Halden, final', row: { price: '$79' }, posts: { instagram: { text: 'The Halden 28 is here.\nOnly $79.' } } });
  });
});

describe('a shot that was put in order', () => {
  const rows = [{ Name: 'Tea', Price: '$3', Photo: 'long.png' }, { Name: 'Cold brew with a slice of orange, steeped for a whole day', Price: '$13.79', Photo: 'wide.png' }];
  function shop(byHand = false) {
    const e = new Editor();
    const free = { ...e.project.assets.ast_still!, hasAlpha: true };
    e.run('add_assets', { assets: [{ ...free, id: 'long', name: 'long.png', width: 500, height: 1100 }, { ...free, id: 'wide', name: 'wide.png', width: 1200, height: 700 }] });
    e.run('add_solid', { color: '#e8d9b5', at: 0, duration: 4, role: 'main' });
    const { clipId: product } = e.run('add_clip', { assetId: 'long', at: 0, duration: 4, role: 'broll', fit: 'contain' });
    const [name, price] = [['Tea', '{Name}', 'headline'], ['$3', '{Price}', 'price']].map(([text, pattern, preset]) => {
      const { clipId } = e.run('add_text', { text: text!, at: 0, duration: 4, preset });
      e.run('set_text', { clipIds: [clipId], pattern: pattern! });
      return clipId;
    });
    e.run('set_column', { clipIds: [product], column: 'Photo' });
    e.run('arrange_shot', { at: 0 });
    if (byHand) e.run('set_clip', { clipIds: [name!], y: -0.4 });
    const { sequences } = e.run<Made>('fill_table', { rows });
    const edges = (seq: Sequence) => ['long.png', 'wide.png', 'Tea', '$3', '$13.79', rows[1]!.Name].flatMap((called) => {
      const clip = seq.tracks.flatMap((t) => t.clips).find((c) => (c.text?.text ?? c.name) === called);
      if (!clip) return [];
      const { cy, height } = roughBox(e.project, seq, clip)!;
      return [{ called, top: (cy - height / 2) / seq.height, bottom: (cy + height / 2) / seq.height }];
    }).toSorted((a, b) => a.top - b.top);
    return { e, price, made: sequences.map((s) => e.project.sequences[s.sequenceId]!), edges };
  }

  it('is put in order again for the words and the picture of every row', () => {
    const { e, made, edges } = shop();
    // The original shows the first row, so that one is the same.
    expect(edges(made[0]!)).toEqual(edges(e.seq));
    const parts = edges(made[1]!);
    expect(parts.map((p) => p.called)).toEqual([rows[1]!.Name, '$13.79', 'wide.png']);
    for (const [i, part] of parts.entries()) if (i) expect(part.top).toBeGreaterThan(parts[i - 1]!.bottom);
  });

  it('stays as somebody has changed it by hand', () => {
    const { e, made } = shop(true);
    const places = (seq: Sequence) => seq.tracks.flatMap((t) => t.clips).filter((c) => c.text).map((c) => c.transform.y);
    expect(places(made[1]!)).toEqual(places(e.seq));
  });
});

describe('an ad that is one of the versions itself', () => {
  /** The ad with the candle for £28, which also serves as the pattern of the others. */
  function candle(text = 'Fig & Cedar, £28') {
    const e = new Editor();
    const price = e.run('add_text', { text, at: 0, duration: 3 }).clipId;
    e.run('set_text', { clipIds: [price], pattern: text.replace('£28', '{Price}') });
    const original = e.seq.id;
    const own = () => e.project.sequences[original]!;
    const made = (): Sequence => {
      const { sequences } = e.run<Made>('fill_table', { sequenceId: original, rows: [{ Price: 'three for £72' }] });
      return e.project.sequences[sequences[0]!.sequenceId]!;
    };
    const updated = (copy: Sequence): Sequence => {
      e.run('update_versions', { from: original, to: [copy.id], part: 'all' });
      return e.project.sequences[copy.id]!;
    };
    return { e, price, own, made, updated };
  }

  it('goes on showing its own price, while every copy gets that of its row', () => {
    const { own, made } = candle();
    const copy = made();
    expect(texts(own())).toEqual(['Fig & Cedar, £28']);
    expect(texts(copy)).toEqual(['Fig & Cedar, three for £72']);
    expect(copy.tracks.flatMap((t) => t.clips)[0]!.text).not.toHaveProperty('pattern');
  });

  it('keeps the price of the copy when its other words change', () => {
    const { e, price, own, made, updated } = candle();
    const copy = made();
    e.run('set_text', { clipIds: [price], text: 'Poured in Leeds, £28' });
    expect(texts(own())).toEqual(['Poured in Leeds, £28']);
    expect(texts(updated(copy))).toEqual(['Poured in Leeds, three for £72']);
  });

  it('keeps the price of the copy when its own becomes another, or goes', () => {
    const { e, price, made, updated } = candle();
    const copy = made();
    for (const text of ['Fig & Cedar, £30', 'Fig & Cedar']) {
      e.run('set_text', { clipIds: [price], text });
      expect(texts(updated(copy))).toEqual(['Fig & Cedar, three for £72']);
    }
  });

  it('is not updated into a copy whose words it has no place for any more', () => {
    const { e, price, own, made } = candle();
    const copy = made();
    e.run('set_text', { clipIds: [price], pattern: null });
    expect(() => e.run('update_versions', { from: own().id, to: [copy.id], part: 'all' })).toThrow('"three for £72" would be lost');
    expect(texts(e.project.sequences[copy.id]!)).toEqual(['Fig & Cedar, three for £72']);
  });

  it('says so when the voice names what the table changes', () => {
    const { e, own, made } = candle();
    made();
    expect(e.lastNotes).toEqual([]);
    e.run('write_captions', { lines: [{ text: 'It is £28.', start: 0, end: 2 }] });
    expect(spokenValues(own())).toEqual(['£28']);
    made();
    expect(e.lastNotes).toEqual(['The voice says "£28" in it too. Give that line another voice there, or take it out.']);
    e.run('write_captions', { lines: [{ text: 'It was £280.', start: 0, end: 2 }] });
    expect(spokenValues(own())).toEqual([]);
  });

  it('takes a pattern only with a field in it', () => {
    const { e, price } = candle();
    expect(() => e.run('set_text', { clipIds: [price], pattern: 'Only today' })).toThrow('"Only today" has no field.');
  });
});

describe('the pattern of a title that gets other words', () => {
  it('goes along with them where the values are still in them, and else stays', () => {
    expect(patternAfter('Only {Price}', 'Only £28', 'Now only £28')).toBe('Now only {Price}');
    expect(patternAfter('{Name} for {Price}', 'Fig for £28', '£28 for Fig')).toBe('{Price} for {Name}');
    expect(patternAfter('Only {Price}', 'Only £28', 'Only £30')).toBe('Only {Price}');
    expect(patternAfter('Only {Price}', 'A gift', 'A present')).toBe('Only {Price}');
    // 2 is not what stands in 28.
    expect(patternAfter('{Count} left', '2 left', 'Only 28 left')).toBe('{Count} left');
  });
});

describe('pictures', () => {
  it('are found by id, by file name with or without its ending and folder, and by the address they came from', () => {
    const { e } = template();
    const { assets } = e.project;
    expect(pictureNamed(assets, 'ast_a')?.id).toBe('ast_a');
    expect(pictureNamed(assets, 'HALDEN-28.JPG')?.id).toBe('ast_a');
    expect(pictureNamed(assets, 'lumen 40')?.id).toBe('ast_b');
    expect(pictureNamed(assets, 'C:\\shop\\pictures\\halden-28.jpg')?.id).toBe('ast_a');
    expect(pictureNamed(assets, 'halden-28.webp')?.id).toBe('ast_a');
    expect(pictureNamed(assets, 'music.mp3')).toBeUndefined();
    const url = 'https://shop.example/files/halden-28.jpg?v=2';
    expect(isAddress(url)).toBe(true);
    expect(pictureNamed(assets, url)).toBeUndefined();
    e.run('set_asset', { assetIds: ['ast_b'], rights: { source: 'shop.example', url } });
    expect(pictureNamed(e.project.assets, url)?.id).toBe('ast_b');
  });

  it('come without their background where the pattern shows one without, as soon as somebody has cut them out', () => {
    const { e, picture } = template();
    const { ast_still: still, ast_a: photo } = e.project.assets;
    const cutOf = (id: string, of: string, createdAt = 1) => ({ ...still!, id, name: `${id}.png`, hasAlpha: true, createdAt, ai: { provider: 'local', model: 'local/flat-background', capability: 'remove-background', prompt: '', costUsd: 0, sourceAssetIds: [of] } });
    e.run('add_assets', { assets: [cutOf('free_still', 'ast_still')] });
    e.run('replace_media', { clipIds: [picture], assetId: 'free_still' });
    const fill = (value: string) => e.run<Made>('fill_table', { rows: [{ Name: 'Halden', Photo: value }] , columns: { price: '' } }).sequences[0]!;
    // Nobody has cut it out, so the ad says what is wrong with it.
    const before = fill('halden-28.jpg');
    expect(pictures(e.project.sequences[before.sequenceId]!)).toEqual(['ast_a']);
    expect(before.gaps!.join()).toContain('shows "halden-28.jpg" with its background');
    e.run('add_assets', { assets: [cutOf('free_a_old', 'ast_a', 1), cutOf('free_a', 'ast_a', 2)] });
    const after = fill('halden-28.jpg');
    expect(pictures(e.project.sequences[after.sequenceId]!)).toEqual(['free_a']);
    expect(after.gaps?.join() ?? '').not.toContain('background');
    // A photo in the pattern gets photos.
    expect(pictureLike(e.project.assets, still, photo!).id).toBe('ast_a');
  });

  it('can only be marked where there is one', () => {
    const { e, name, picture } = template();
    expect(() => e.run('set_column', { clipIds: [name], column: 'Photo' })).toThrow(/is not a picture or video/);
    e.run('set_column', { clipIds: [picture], column: null });
    expect(e.clip(picture).column).toBeUndefined();
  });
});

describe('colours of a table', () => {
  it('go onto cards and shapes, and what is no colour stops it', () => {
    const { e } = template();
    const card = e.run('add_solid', { color: '#1f3a34', at: 0, duration: 4, role: 'overlay' }).clipId;
    const box = e.run('add_shape', { shape: 'rect', at: 0, duration: 4, fill: '#1f3a34' }).clipId;
    e.run('set_column', { clipIds: [card, box], column: 'Colour' });
    expect(fieldsOf(e.seq, e.project).find((f) => f.name === 'Colour')).toEqual({ name: 'Colour', kind: 'color', clipIds: [card, box] });
    const fill = (Colour: string) => e.run<Made>('fill_table', { rows: [{ Name: 'Vanilla', Colour }], columns: { price: '', photo: '' } }).sequences[0]!;
    const painted = (id: string) => e.project.sequences[id]!.tracks.flatMap((t) => t.clips).filter((c) => c.column === 'Colour').map(paintOf);
    const vanilla = fill('#C9973F').sequenceId;
    expect(painted(vanilla)).toEqual(['#c9973f', '#c9973f']);
    // A card is called by its colour, so the timeline would name the one of the original.
    expect(e.project.sequences[vanilla]!.tracks.flatMap((t) => t.clips).find((c) => c.kind === 'solid')!.name).toBe('Colour #c9973f');
    expect(painted(fill('c93').sequenceId)).toEqual(['#cc9933', '#cc9933']);
    const empty = fill('');
    expect(painted(empty.sequenceId)).toEqual(['#1f3a34', '#1f3a34']);
    expect(empty.gaps!.join()).toContain('has no Colour, so the colour of the original stays');
    expect(() => fill('vanilla')).toThrow('"vanilla" is not a colour.');
    // The number of an article is not taken for one on its own.
    expect([isColor('#C9973F'), isColor('#c93'), isColor('123456'), colorNamed('123456')]).toEqual([true, true, false, '#123456']);
  });

  it('leave no words behind that have the colour of their card', () => {
    const e = new Editor();
    e.run('set_brand', { colors: ['#e8d9b5', '#1f3a34', '#d8562a'] });
    const card = e.run('add_solid', { color: '#e8d9b5', at: 0, duration: 4, role: 'main' }).clipId;
    e.run('add_text', { text: '{Name}', at: 0, duration: 4, y: -0.3, style: { size: 80, fill: '#1f3a34', stroke: { width: 0 }, shadow: { enabled: false } } });
    // Somebody wanted this one so, and it is no business of the table.
    e.run('add_text', { text: 'Hardly there', at: 0, duration: 4, y: 0.3, style: { size: 80, fill: '#e8dfc8', stroke: { width: 0 }, shadow: { enabled: false } } });
    e.run('set_column', { clipIds: [card], column: 'Colour' });
    const { sequences } = e.run<Made>('fill_table', { rows: [{ Name: 'Original', Colour: '#1F3A34' }, { Name: 'Vanilla', Colour: '#C9973F' }] });
    const inks = sequences.map(({ sequenceId }) => e.project.sequences[sequenceId]!.tracks.flatMap((t) => t.clips).filter((c) => c.text).map((c) => c.text!.style.fill));
    expect(inks).toEqual([['#e8d9b5', '#e8dfc8'], ['#1f3a34', '#e8dfc8']]);
  });
});

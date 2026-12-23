import { describe, expect, it } from 'vitest';
import { overlap, roughBox } from '../boxes';
import { STICKERS, STICKER_MOVES, cardFields, cardName, cardSize, cardTemplate, givenBy, startValues, stickerOf } from '../cards';
import { MOTIONS } from '../motion';
import { runCommand } from './index';
import { placeSticker } from './stickers';
import { Editor } from './testing';

const put = (e: Editor, sticker: string, more: object = {}) => e.clip(e.run('add_sticker', { sticker, at: 0, ...more } as never).clipId);
const frame = { width: 1080, height: 1920 };
/** The box a sticker stands in, as fractions of the frame. */
const boxOf = (clip: ReturnType<typeof put>, seq = frame) => {
  const size = cardSize(clip.card!, seq);
  const [w, h] = [size.width / seq.width, size.height / seq.height];
  return { left: clip.transform.x - w / 2, right: clip.transform.x + w / 2, top: clip.transform.y - h / 2, bottom: clip.transform.y + h / 2 };
};

describe('the table of stickers', () => {
  it('has more than forty, each with a name and a use of its own and other words to find it by', () => {
    expect(STICKERS.length).toBeGreaterThanOrEqual(40);
    for (const key of ['id', 'name', 'about'] as const) expect(new Set(STICKERS.map((s) => s[key])).size, key).toBe(STICKERS.length);
    for (const s of STICKERS) expect(s.words.split(' ').length, s.id).toBeGreaterThan(3);
  });

  it('moves in ways there are', () => {
    for (const move of Object.values(STICKER_MOVES)) if (move) expect(MOTIONS.find((m) => m.id === move.id)?.kind, move.id).toBe('loop');
  });

  it('starts with words that promise nothing, or with a blank', () => {
    const plain = /^(Sale|New|New in|Wow!|Only today|Your code|Our pick|How to|Don't forget|Hello!|What\?!|Hmm…|1|€|Follow|Like|Subscribe|Comment|Share|Save|Shop now|Link in bio|Swipe up)?$/;
    for (const { id } of STICKERS) {
      const { fields } = cardTemplate(`sticker-${id}`)!;
      for (const field of fields.filter((f) => f.type === 'text')) {
        const start = String(startValues([field])[field.key]);
        expect(plain.test(start) || /^\[[^\]]+\]$/.test(start), `${id}: ${start}`).toBe(true);
      }
    }
  });

  it('takes the price and its currency from the product', () => {
    const { brand, ad } = new Editor().project;
    const given = givenBy({ brand, ad: { ...ad, product: { ...ad.product, price: '$24' } } });
    expect(startValues(cardTemplate('sticker-price-tag')!.fields, given).words).toBe('$24');
    expect(startValues(cardTemplate('sticker-coin')!.fields, given).words).toBe('$');
  });
});

describe('add_sticker', () => {
  it('puts every one of them in the frame, clear of the buttons the apps draw', () => {
    for (const { id } of STICKERS) {
      const e = new Editor();
      const box = boxOf(put(e, id));
      expect(box.left, id).toBeGreaterThanOrEqual(-0.5);
      expect(box.right, id).toBeLessThanOrEqual(0.5);
      expect(box.top, id).toBeGreaterThan(-0.4);
      expect(box.bottom, id).toBeLessThan(0.36);
    }
  });

  it('writes on it and calls it by what it says', () => {
    const e = new Editor();
    const clip = put(e, 'seal', { words: '2 for 1', small: 'Only now' });
    expect(cardFields(clip.card!).text('words')).toBe('2 for 1');
    expect(clip).toMatchObject({ name: 'Seal: 2 for 1', motionIn: { id: 'pop' }, motionLoop: { id: 'wiggle' }, transform: { rotation: -8 } });
    expect(() => put(e, 'star', { words: 'Top' })).toThrow(/no field "words"/);
    expect(put(e, 'heart', { move: 'float' }).motionLoop?.id).toBe('float');
    expect(put(e, 'seal', { move: 'none' })).not.toHaveProperty('motionLoop');
  });

  it('has its own colours, or all of the brand\'s', () => {
    const e = new Editor();
    e.run('set_brand', { colors: ['#102030', '#fdf6ec', '#ff5500'] });
    expect(put(e, 'heart').card!.fields).toMatchObject({ color: '#ff4a56' });
    expect(put(e, 'seal').card!.fields).toMatchObject({ color: '#ff5500' });
    expect(put(e, 'heart', { colors: 'brand' }).card!.fields).toMatchObject({ color: '#ff5500' });
    expect(put(e, 'heart', { fields: { color: '#00ff00' } }).card!.fields).toMatchObject({ color: '#00ff00' });
  });

  it('sits on the corner of a thing, and changes sides at the edge of the frame', () => {
    const e = new Editor();
    const thing = { x: 0, y: 0.1, width: 0.5, height: 0.3 };
    const clip = put(e, 'seal', { on: thing });
    expect(clip.transform.x).toBeGreaterThan(0.15);
    expect(clip.transform.y).toBeLessThan(0);
    expect(clip.card!.width).toBeLessThan(0.32);
    const right = put(e, 'seal', { on: { x: 0.25, y: 0, width: 0.4, height: 0.3 } });
    expect(right.transform.x).toBeLessThan(0.1);
  });

  it('points at a thing from the side with more room, without lying on it', () => {
    const e = new Editor();
    const [left, right] = [{ x: 0.2, y: 0, width: 0.3, height: 0.2 }, { x: -0.2, y: 0, width: 0.3, height: 0.2 }];
    const before = put(e, 'hand', { on: left });
    expect(before.transform.flipX).toBe(false);
    expect(boxOf(before).right).toBeLessThan(0.05);
    const after = put(e, 'hand', { on: right });
    expect(after.transform.flipX).toBe(true);
    expect(boxOf(after).left).toBeGreaterThan(-0.05);
    const above = put(e, 'hand-down', { on: { x: 0, y: 0.2, width: 0.5, height: 0.1 } });
    expect(boxOf(above).bottom).toBeLessThan(0.15);
  });

  it('looks for room of its own beside titles and other stickers, and is where one asks for it otherwise', () => {
    const e = new Editor();
    const title = e.run('add_text', { text: 'A headline over two lines of the picture', at: 0, y: -0.15, duration: 5 }).clipId;
    const some = ['seal', 'heart', 'star', 'price-tag'].map((s) => put(e, s));
    const boxes = [title, ...some.map((c) => c.id)].map((id) => roughBox(e.project, e.seq, e.clip(id))!);
    for (const [i, one] of boxes.entries()) for (const other of boxes.slice(i + 1)) expect(overlap(one, other)).toBeLessThan(0.05);
    expect(put(e, 'heart', { y: 0.1 }).transform).toMatchObject({ x: 0, y: 0.1 });
    const later = put(new Editor(), 'heart');
    e.run('delete_clips', { clipIds: [title, ...some.map((c) => c.id)], ripple: 'none' });
    expect(put(e, 'heart', { at: 8 }).transform).toMatchObject({ x: 0, y: later.transform.y });
  });

  it('stays in the frame wherever the thing is', () => {
    const e = new Editor();
    const area = { top: 0.1, bottom: 0.2, left: 0.05, right: 0.12, placements: [] };
    for (const { id } of STICKERS) {
      const size = cardSize(put(e, id).card!, frame);
      for (const x of [-0.5, -0.2, 0, 0.3, 0.5]) for (const y of [-0.5, 0, 0.5]) for (const w of [0, 0.3, 1]) {
        const at = placeSticker(stickerOf(`sticker-${id}`)!, { width: size.width / 1080, height: size.height / 1920 }, { x, y, width: w, height: w }, frame, area);
        const reach = Math.abs(at.x) + (size.width / 1080) * at.grow / 2;
        expect(reach, `${id} at ${x}, ${y}`).toBeLessThanOrEqual(0.5);
        expect(Math.abs(at.y) + ((size.height / 1920) * at.grow) / 2, `${id} at ${x}, ${y}`).toBeLessThanOrEqual(0.5);
      }
    }
  });
});

describe('set_sticker', () => {
  it('makes it another one: words and chosen colours go along, what it started with does not', () => {
    const e = new Editor();
    const { id } = put(e, 'seal');
    e.run('set_sticker', { clipIds: [id], sticker: 'scallop' });
    expect(e.clip(id)).toMatchObject({ name: 'Scalloped badge: New', card: { template: 'sticker-scallop', fields: { words: 'New' } }, transform: { rotation: 6 }, motionLoop: { id: 'pulse' } });
    e.run('set_card', { clipIds: [id], fields: { words: 'Vegan', color: '#2f9e44', style: 'inked' } });
    e.run('set_clip', { clipIds: [id], rotation: 20 });
    e.run('set_sticker', { clipIds: [id], sticker: 'seal' });
    expect(e.clip(id)).toMatchObject({ card: { fields: { words: 'Vegan', color: '#2f9e44', style: 'inked' } }, transform: { rotation: 20 } });
    expect(e.clip(id).name).toBe(cardName(e.clip(id).card!));
    e.run('set_sticker', { clipIds: [id], sticker: 'heart' });
    expect(e.clip(id).card!.fields).not.toHaveProperty('words');
  });

  it('puts on the colours of the brand and takes them off again', () => {
    const e = new Editor();
    const { id } = put(e, 'heart');
    e.run('set_sticker', { clipIds: [id], colors: 'brand' });
    expect(e.clip(id).card!.fields.color).toBe('#d7f64a');
    e.run('set_sticker', { clipIds: [id], sticker: 'flame' });
    expect(e.clip(id).card!.fields).toMatchObject({ color: '#d7f64a', second: '#111111' });
    e.run('set_sticker', { clipIds: [id], colors: 'own' });
    expect(e.clip(id).card!.fields).toMatchObject({ color: '#ff7a2f', second: '#ffd84d' });
  });

  it('keeps its size for a frame of another shape, and only works on stickers', () => {
    const e = new Editor();
    const { id, card } = put(e, 'seal');
    const { project, output } = runCommand(e.project, 'duplicate_sequence', { sequenceId: e.seq.id, aspect: '16:9' });
    const copy = project.sequences[(output as { sequenceId: string }).sequenceId]!;
    const same = copy.tracks.flatMap((t) => t.clips).find((c) => c.card)!;
    expect(cardSize(same.card!, copy).width).toBeCloseTo(cardSize(card!, e.seq).width, 0);
    const { clipId } = e.run('add_card', { template: 'review', at: 5 });
    expect(() => e.run('set_sticker', { clipIds: [clipId, id], sticker: 'heart' })).toThrow(/is not a sticker/);
  });
});

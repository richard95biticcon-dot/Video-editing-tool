import { describe, expect, it } from 'vitest';
import { overlap, roughBox, upright } from '../boxes';
import { makeAsset } from '../defaults';
import type { Box } from '../layout';
import { STILL } from '../motion';
import { photoFit } from '../photos';
import { pictureOnCanvas, spotOnCanvas } from '../picture';
import type { Area, Asset, Clip } from '../types';
import { Editor } from './testing';

/** Measured on real photos: a flame high above the label of its candle, and a whole candle on a table. */
const FLAME = makeAsset({ id: 'ast_flame', kind: 'image', name: 'flame.jpg', width: 1150, height: 1437, tones: { colors: '', busy: ['02101200', '11011010', '10122110', '21143100', '45544564', '01000000', '13222231', '52432325'].join(''), main: { x: 0.094, y: 0.858, width: 0.823, height: 0.142 } } });
const TABLE = makeAsset({ id: 'ast_table', kind: 'image', name: 'table.jpg', width: 3000, height: 2000, tones: { colors: '', busy: ['11000000', '01021111', '10112111', '20144102', '11155102', '00072100', '00055100', '00000000'].join(''), main: { x: 0.433, y: 0.363, width: 0.221, height: 0.531 } } });
const BURNING: Area = { x: 0.44, y: 0.32, width: 0.12, height: 0.24 };

/** An upright video with one photo that fills the frame, as ads are built. */
function over(photo: Asset) {
  const e = new Editor();
  e.run('add_assets', { assets: [photo] });
  e.run('set_sequence', { aspect: '9:16' });
  const { clipId } = e.run('add_clip', { assetId: photo.id, at: 0, duration: 4, fit: 'cover' });
  const { x, y } = photoFit(photo, e.seq, 0)!;
  e.run('set_clip', { clipIds: [clipId], x, y });
  const words = () => e.seq.tracks.flatMap((t) => t.clips).find((c) => c.text ?? c.card)!;
  const box = (clip: Clip) => upright(roughBox(e.project, e.seq, clip)!);
  const onIt = (part: Area): number => {
    const map = pictureOnCanvas({ clip: e.seq.tracks.flatMap((t) => t.clips).find((c) => c.assetId === photo.id)!, motion: STILL, sourceTime: 0 }, photo, e.seq);
    const seen: Box = upright(spotOnCanvas(map, { x: part.x + part.width / 2, y: part.y + part.height / 2, width: part.width, height: part.height, turn: 0 }));
    return overlap(box(words()), seen);
  };
  return { e, words, onIt };
}

describe('in a copy of another shape', () => {
  it('a title that stood above something in a photo does not lie on it', () => {
    for (const [photo, thing] of [[FLAME, BURNING], [TABLE, TABLE.tones!.main!]] as const) {
      for (const aspect of ['16:9', '1:1', '4:5']) {
        const { e, words, onIt } = over(photo);
        e.run('add_text', { text: 'a cabin, in a jar', at: 0, duration: 3, preset: 'headline', y: -0.27, style: { size: 80 } });
        expect(onIt(thing)).toBeLessThan(0.05);
        e.run('duplicate_sequence', { aspect });
        expect(onIt(thing), `${photo.name} ${aspect}`).toBeLessThan(0.1);
        expect(Math.abs(words().transform.x) > 0.1, 'beside it').toBe(aspect === '16:9' && photo === FLAME);
      }
    }
  });

  it('a graphic goes beside what it had to lie on in the upright frame, and a sticker stays on it', () => {
    const { e, words, onIt } = over(TABLE);
    e.run('add_card', { template: 'review', at: 0, duration: 4, y: 0.1, fields: { text: 'Third order. That says it.', name: 'Tom' } });
    expect(onIt(TABLE.tones!.main!)).toBeGreaterThan(0.5);
    e.run('duplicate_sequence', { aspect: '16:9' });
    expect(onIt(TABLE.tones!.main!)).toBeLessThan(0.1);
    expect(Math.abs(words().transform.x)).toBeGreaterThan(0.2);

    const other = over(TABLE);
    other.e.run('add_sticker', { sticker: 'heart', at: 0, x: 0, y: 0.1 });
    other.e.run('duplicate_sequence', { aspect: '16:9' });
    expect(other.words().transform.x).toBe(0);
  });

  it('what somebody gave a movement keeps it', () => {
    const { e, words } = over(TABLE);
    const { clipId } = e.run('add_card', { template: 'review', at: 0, duration: 4, y: 0.1 });
    e.run('set_keyframes', { clipId, path: 'transform.x', keys: [{ t: 0, v: -0.2 }, { t: 1, v: 0 }] });
    e.run('duplicate_sequence', { aspect: '16:9' });
    expect(words().keyframes['transform.x']!.map((k) => k.v)).toEqual([-0.2, 0]);
    expect(words().transform.x).toBe(0);
  });
});

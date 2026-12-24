import { describe, expect, it } from 'vitest';
import { holdsWork } from '../built';
import { makeAsset } from '../defaults';
import { undo } from '../history';
import { captionsOf } from '../seams';
import { allClips } from '../timeline';
import type { Clip, Sequence } from '../types';
import { originalShape, versionsOf } from '../versions';
import { Editor } from './testing';

const transcripts = { ast_voice: { assetId: 'ast_voice', language: 'en', provider: 'test', words: 'One two three four five six'.split(' ').map((text, i) => ({ text, start: i, end: i + 0.6 })) } };

/** An upright video made by hand, with a price and a sticker over a film, and a square copy of it. `open` is the one that edits go to. */
function priced() {
  const e = new Editor({ transcripts });
  const tall = e.seq.id;
  e.run('add_clip', { assetId: 'ast_tall', at: 0, duration: 2, beat: 'hook' });
  e.run('add_clip', { assetId: 'ast_wide', at: 2, from: 20, duration: 6 });
  const { clipId: price } = e.run<{ clipId: string }>('add_text', { text: '12.90', at: 3, duration: 3, y: -0.2 });
  const { clipId: mark } = e.run<{ clipId: string }>('add_clip', { assetId: 'ast_still', at: 3, duration: 3, role: 'overlay' });
  e.run('set_clip', { clipIds: [mark], x: -0.2, y: 0.1, scale: 0.3 });
  const { sequenceId: square } = e.run<{ sequenceId: string }>('duplicate_sequence', { aspect: '1:1', name: 'Square' });
  const seq = (id: string): Sequence => e.project.sequences[id]!;
  const clipsOf = (id: string): Clip[] => seq(id).tracks.flatMap((t) => t.clips);
  const text = (id: string) => clipsOf(id).find((c) => c.text)!;
  const still = (id: string) => seq(id).tracks.find((t) => t.role === 'overlay' && t.clips.some((c) => c.assetId))!.clips.find((c) => c.assetId === 'ast_still')!;
  const wide = (id: string) => clipsOf(id).find((c) => c.assetId === 'ast_wide' && c.kind === 'video')!;
  const open = (id: string) => e.run('activate_sequence', { sequenceId: id });
  const update = (to = [square], part = 'all', from = tall) => e.run<{ updated: { sequenceId: string; keptPlaces?: number }[] }>('update_versions', { from, to, part }).updated;
  return { e, tall, square, price, mark, seq, clipsOf, text, still, wide, open, update };
}

describe('what somebody has put in its place in another shape', () => {
  it('stays there when the copy is made again, with the new words of the original', () => {
    const { e, tall, square, price, seq, text, still, wide, open, update } = priced();
    e.run('set_clip', { clipIds: [text(square).id], x: 0.21, y: 0.33 });
    e.run('set_text', { clipIds: [text(square).id], style: { size: 150 } });
    e.run('set_clip', { clipIds: [still(square).id], enabled: false });
    e.run('set_clip', { clipIds: [wide(square).id], x: 0.1, scale: 1.4 });
    // That is no work that would be lost, so the app marks this copy by itself.
    expect(holdsWork(seq(square), 'all')).toBe(false);
    open(tall);
    e.run('set_text', { clipIds: [price], text: '14.90' });
    // A second less at the beginning, so everything comes earlier.
    e.run('delete_ranges', { ranges: [{ start: 0.5, end: 1.5 }] });
    expect(update()).toEqual([expect.objectContaining({ sequenceId: square, keptPlaces: 3 })]);
    expect(text(square)).toMatchObject({ start: 60, text: { text: '14.90', style: { size: 150 } }, transform: { x: 0.21, y: 0.33 } });
    expect(still(square).enabled).toBe(false);
    expect(still(tall).enabled).toBe(true);
    expect(wide(square).transform).toMatchObject({ x: 0.1, scale: 1.4 });
    // And the next time as well.
    open(tall);
    e.run('set_text', { clipIds: [price], text: '15.90' });
    update();
    expect(text(square)).toMatchObject({ text: { text: '15.90' }, transform: { x: 0.21, y: 0.33 } });
  });

  it('takes the size from the original where only the place was changed, and the other way round', () => {
    const { e, tall, square, price, text, still, mark, open, update } = priced();
    e.run('set_clip', { clipIds: [text(square).id], y: 0.3 });
    e.run('set_clip', { clipIds: [still(square).id], scale: 0.5 });
    open(tall);
    e.run('set_text', { clipIds: [price], style: { size: 200 } });
    update();
    expect(text(square)).toMatchObject({ text: { style: { size: 200 } }, transform: { y: 0.3 } });
    expect(still(square).transform.scale).toBe(0.5);
    expect(e.clip(mark).transform.scale).toBe(0.3);
  });

  it('goes along with the original when somebody has moved it there after that', () => {
    const { e, tall, square, price, text, open, update } = priced();
    e.run('set_clip', { clipIds: [text(square).id], y: 0.4 });
    open(tall);
    e.run('set_clip', { clipIds: [price], y: -0.05 });
    expect(update()[0]!.keptPlaces).toBeUndefined();
    expect(text(square).transform.y).toBeLessThan(0.1);
    // From here on it is the place in the copy that was chosen last.
    open(square);
    e.run('set_clip', { clipIds: [text(square).id], y: 0.4 });
    update();
    expect(text(square).transform.y).toBe(0.4);
  });

  it('keeps a path through a shot on its pictures, and lets go of it when the shot plays at another speed', () => {
    const { e, tall, square, wide, open, update } = priced();
    e.run('set_keyframes', { clipId: wide(square).id, path: 'transform.x', keys: [{ t: 0, v: -0.1 }, { t: 3, v: 0.1 }] });
    open(tall);
    e.run('trim_clip', { clipId: wide(tall).id, startBy: 1, ripple: 'track' });
    update();
    expect(wide(square).keyframes['transform.x']!.map((k) => k.t)).toEqual([-30, 60]);
    open(tall);
    e.run('set_speed', { clipId: wide(tall).id, speed: 2 });
    update();
    expect(wide(square).keyframes['transform.x']).toBeUndefined();
  });

  it('counts for captions as well, but not where they only made way', () => {
    const e = new Editor({ transcripts });
    const tall = e.seq.id;
    e.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 6 });
    e.run('add_clip', { assetId: 'ast_voice', at: 0 });
    e.run('add_captions', { preset: 'native' });
    const { sequenceId: square } = e.run<{ sequenceId: string }>('duplicate_sequence', { aspect: '1:1' });
    const style = () => captionsOf(e.project.sequences[square]!)!.captionStyle!;
    const found = style().y;
    e.run('set_caption_style', { style: { y: -0.3, size: 90 } });
    expect(style()).toMatchObject({ y: -0.3, size: 90 });
    expect(e.run<{ updated: object[] }>('update_versions', { from: tall, to: [square], part: 'all' }).updated).toEqual([expect.objectContaining({ keptPlaces: 1 })]);
    expect(style()).toMatchObject({ y: -0.3, size: 90 });
    expect(found).not.toBe(-0.3);
  });

  it('is not what keeps a change of the words, which is lost and counts as work', () => {
    const { e, tall, square, seq, text, open, update } = priced();
    e.run('set_text', { clipIds: [text(square).id], text: 'Only 12.90' });
    expect(holdsWork(seq(square), 'all')).toBe(true);
    open(tall);
    update();
    expect(text(square).text!.text).toBe('12.90');
    open(square);
    expect(holdsWork(seq(square), 'all')).toBe(false);
  });

  it('leaves a line break where somebody has put it for this shape', () => {
    const { e, tall, square, price, seq, text, open, update } = priced();
    open(tall);
    e.run('set_text', { clipIds: [price], text: 'Only 12.90 a can' });
    update();
    open(square);
    e.run('set_text', { clipIds: [text(square).id], text: 'Only 12.90\na can' });
    expect(holdsWork(seq(square), 'all')).toBe(false);
    open(tall);
    e.run('set_text', { clipIds: [price], style: { fill: '#ff0000' } });
    update();
    expect(text(square).text).toMatchObject({ text: 'Only 12.90\na can', style: { fill: '#ff0000' } });
  });
});

/** The same video with another first shot, and a square copy of each: A and B upright, A and B square. */
function campaign() {
  const p = priced();
  const { e, tall, open } = p;
  open(tall);
  const { sequenceId: tallB } = e.run<{ sequenceId: string }>('duplicate_sequence', { name: 'B' });
  e.run('replace_media', { clipIds: [e.track('main').clips[0]!.id], assetId: 'ast_still' });
  const { sequenceId: squareB } = e.run<{ sequenceId: string }>('duplicate_sequence', { aspect: '1:1', name: 'B square' });
  const marked = (from: string) => versionsOf(e.project, p.seq(from)).filter((v) => v.expected).map((v) => v.seq.id).sort();
  const behind = (from: string) => versionsOf(e.project, p.seq(from)).filter((v) => v.expected && v.step === 'behind').map((v) => v.seq.id).sort();
  return { ...p, tallB, squareB, marked, behind };
}

describe('several openings in several shapes', () => {
  it('marks from a copy only what has its shape, and from the original everything', () => {
    const { e, tall, square, tallB, squareB, marked, seq } = campaign();
    expect(marked(tall)).toEqual([square, tallB, squareB].sort());
    expect(marked(square)).toEqual([squareB]);
    expect(originalShape(e.project, seq(square))?.id).toBe(tall);
    expect(originalShape(e.project, seq(tallB))).toBeUndefined();
  });

  it('says which ones do not have the last changes yet', () => {
    const { e, tall, square, tallB, squareB, price, behind, open, update } = campaign();
    expect(behind(tall)).toEqual([]);
    open(tall);
    // A note for oneself is nothing that anybody else has to get.
    e.run('add_marker', { at: 1, name: 'Ask about the price', kind: 'todo' });
    expect(behind(tall)).toEqual([]);
    // Only this video has this opening, so the other openings have nothing to take over.
    e.run('set_clip', { clipIds: [e.track('main').clips[0]!.id], scale: 1.2 });
    expect(behind(tall)).toEqual([square]);
    e.run('trim_clip', { clipId: e.track('main').clips[0]!.id, endBy: -0.5, ripple: 'all' });
    expect(behind(tall)).toEqual([square]);
    e.run('set_text', { clipIds: [price], text: '14.90' });
    expect(behind(tall)).toEqual([square, tallB, squareB].sort());
    e.project = undo(e.project, e.history)!.project;
    expect(behind(tall)).toEqual([square]);
    open(tall);
    e.run('set_text', { clipIds: [price], text: '14.90' });
    update([square], 'all');
    expect(behind(tall)).toEqual([tallB, squareB].sort());
    update([tallB, squareB], 'body');
    expect(behind(tall)).toEqual([]);
    expect(behind(square)).toEqual([]);
    expect(behind(tallB)).toEqual([]);
  });

  it('brings what was put in its place in one square version into the other square ones', () => {
    const { e, tall, square, tallB, squareB, price, text, behind, open, update } = campaign();
    open(square);
    e.run('set_clip', { clipIds: [text(square).id], x: 0.21, y: 0.33 });
    expect(behind(square)).toEqual([squareB]);
    open(tall);
    e.run('set_text', { clipIds: [price], text: '14.90' });
    update([square], 'all');
    update([tallB, squareB], 'body');
    expect([square, squareB].map((id) => [text(id).text!.text, text(id).transform.x, text(id).transform.y])).toEqual(Array(2).fill(['14.90', 0.21, 0.33]));
    expect(text(tallB)).toMatchObject({ text: { text: '14.90' }, transform: { x: 0 } });
    expect(behind(tall)).toEqual([]);
    expect(behind(square)).toEqual([]);
  });

  it('knows that an edit in all of them at once is in each of them', () => {
    const e = new Editor({ transcripts });
    const tall = e.seq.id;
    e.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 6, beat: 'hook' });
    e.run('add_clip', { assetId: 'ast_voice', at: 0 });
    const { sequenceId: square } = e.run<{ sequenceId: string }>('duplicate_sequence', { aspect: '1:1' });
    const step = () => versionsOf(e.project, e.project.sequences[tall]!).find((v) => v.seq.id === square)!.step;
    e.run('activate_sequence', { sequenceId: tall });
    e.run('cut_words', { words: [{ assetId: 'ast_voice', from: 2, to: 3 }] });
    expect(step()).toBe('behind');
    e.run('update_versions', { to: [square], part: 'all' });
    e.run('cut_words', { words: [{ assetId: 'ast_voice', from: 4, to: 4 }], everywhere: true });
    const played = (id: string) => e.project.sequences[id]!.tracks.find((t) => t.kind === 'audio' && t.clips.length)!.clips.map((c) => [c.sourceIn, c.duration]);
    expect(played(square)).toEqual(played(tall));
    expect(step()).toBe('same');
  });

  it('tells places of its own from those that came along with a body', () => {
    const { e, tall, square, squareB, price, seq, text, still, open, update } = campaign();
    const work = (id: string) => holdsWork(seq(id), 'body', 'lost');
    open(square);
    e.run('set_clip', { clipIds: [text(square).id], y: 0.33 });
    expect([work(square), work(squareB)]).toEqual([true, false]);
    update([squareB], 'body', square);
    expect(text(squareB).transform.y).toBe(0.33);
    expect([work(square), work(squareB)]).toEqual([true, false]);
    open(squareB);
    e.run('set_clip', { clipIds: [still(squareB).id], x: 0.3 });
    expect(work(squareB)).toBe(true);
    // It still has them when it is updated from the original, although the way through the other square one is shut now.
    open(square);
    e.run('set_text', { clipIds: [text(square).id], text: 'Something else' });
    open(tall);
    e.run('set_text', { clipIds: [price], text: '14.90' });
    update([squareB], 'body');
    expect(text(squareB)).toMatchObject({ text: { text: '14.90' }, transform: { y: 0.33 } });
    expect(still(squareB).transform.x).toBe(0.3);
  });

  it('does not take the way through a square version that has work of its own', () => {
    const { e, tall, square, squareB, price, text, open, update } = campaign();
    open(square);
    e.run('set_text', { clipIds: [text(square).id], text: 'Something else' });
    open(tall);
    e.run('set_text', { clipIds: [price], text: '14.90' });
    update([squareB], 'body');
    expect(text(squareB).text!.text).toBe('14.90');
  });
});

describe('what somebody has put in its place in an ad', () => {
  /** An ad of a script with a translation. The title of the second beat is moved in both. */
  function translated() {
    const e = new Editor({ transcripts });
    e.run('set_product', { name: 'Serum', imageAssetIds: ['ast_still'] });
    const { scriptId, beats } = e.run<{ scriptId: string; beats: { id: string }[] }>('add_script', { title: 'PAS', beats: [
      { role: 'hook', vo: 'Stop.', overlay: 'Dull skin?', seconds: 2, assetId: 'ast_tall' }, { role: 'demo', overlay: 'Two drops', seconds: 6, assetId: 'ast_wide' }, { role: 'cta', overlay: 'Shop now', seconds: 3 },
    ] });
    e.run('build_ads', { scriptIds: [scriptId] });
    const ad = e.seq.id;
    const title = (id: string, words: string) => e.project.sequences[id]!.tracks.flatMap((t) => t.clips).find((c) => c.text?.text === words)!;
    return { e, ad, scriptId, beat: beats[1]!.id, title };
  }

  it('stays there when the ad is built again from its script', () => {
    const { e, ad, scriptId, beat, title } = translated();
    e.run('set_clip', { clipIds: [title(ad, 'Two drops').id], x: 0.12, y: -0.31 });
    expect(holdsWork(e.project.sequences[ad]!, 'plan')).toBe(false);
    e.run('set_beat', { scriptId, beatId: beat, overlay: 'Three drops' });
    e.run('renew_ads', { sequenceIds: [ad] });
    expect(title(ad, 'Three drops').transform).toMatchObject({ x: 0.12, y: -0.31 });
    // And so it does in a copy of the same shape.
    const { sequenceId: copy } = e.run<{ sequenceId: string }>('duplicate_sequence', { sequenceId: ad });
    expect(holdsWork(e.project.sequences[copy]!, 'plan')).toBe(false);
    e.run('set_beat', { scriptId, beatId: beat, overlay: 'Four drops' });
    e.run('renew_ads', { sequenceIds: [copy] });
    expect(title(copy, 'Four drops').transform).toMatchObject({ x: 0.12, y: -0.31 });
  });

  it('stays there when it is translated again', () => {
    const { e, ad, title } = translated();
    const into = (written: string, more = {}) => e.run<{ sequenceId: string }>('dub_sequence', { sequenceId: ad, language: 'de', lines: [], written: [{ text: written, places: [{ clipId: title(ad, 'Two drops').id }] }], ...more }).sequenceId;
    const german = into('Zwei Tropfen');
    e.run('set_clip', { clipIds: [title(german, 'Zwei Tropfen').id], y: -0.31 });
    expect(into('Nur zwei Tropfen', { insteadOf: german })).toBe(german);
    expect(title(german, 'Nur zwei Tropfen').transform.y).toBe(-0.31);
  });

  /** The same with captions, a song and a closing card that the app has arranged. */
  function closing() {
    const p = translated();
    const { e, ad, scriptId, beat } = p;
    const ast_logo = makeAsset({ id: 'ast_logo', kind: 'image', name: 'logo.png', role: 'logo', hasAlpha: true, width: 1000, height: 400 });
    e.project = { ...e.project, assets: { ...e.project.assets, ast_logo } };
    e.run('set_brand', { name: 'Halden', website: 'halden.example', logoAssetId: 'ast_logo' });
    e.run('set_ad_settings', { musicAssetId: 'ast_music' });
    e.run('renew_ads', { sequenceIds: [ad] });
    const all = () => allClips(e.project.sequences[ad]!);
    const named = (name: string) => all().find(({ clip }) => (clip.caption ? clip.caption.words.map((w) => w.text).join(' ') : clip.text?.text ?? clip.name) === name)!.clip;
    /** Another text in the film, and all of it built again. */
    const again = () => {
      e.run('set_beat', { scriptId, beatId: beat, overlay: 'Three drops' });
      e.run('renew_ads', { sequenceIds: [ad] });
      expect(all().some(({ clip }) => clip.text?.text === 'Three drops')).toBe(true);
    };
    return { ...p, all, named, again };
  }

  it('stays hidden, whatever it is', () => {
    const things = closing().all().map(({ clip, track }) => [track.role, clip.kind, clip.name]);
    expect(new Set(things.map(([role]) => role))).toEqual(new Set(['main', 'broll', 'overlay', 'captions', 'music']));
    for (const i of things.keys()) {
      const { e, ad, all, again } = closing();
      e.run('set_clip', { clipIds: [all()[i]!.clip.id], enabled: false });
      expect(holdsWork(e.project.sequences[ad]!, 'plan')).toBe(false);
      again();
      expect(all().flatMap(({ clip, track }) => (clip.enabled ? [] : [[track.role, clip.kind, clip.name === 'Three drops' ? 'Two drops' : clip.name]]))).toEqual([things[i]]);
    }
  });

  it('leaves the song silent when it is another one, which is over sooner and begins again', () => {
    const { e, all, named, again } = closing();
    e.run('set_clip', { clipIds: [named('music.mp3').id], enabled: false });
    e.run('set_ad_settings', { musicAssetId: 'ast_voice' });
    again();
    expect(all().filter(({ track }) => track.role === 'music').map(({ clip }) => [clip.assetId, clip.enabled])).toEqual(Array(2).fill(['ast_voice', false]));
  });

  it('keeps sizes on the closing card, and the others make room for them as before', () => {
    for (const [name, edit, input] of [
      ['Shop now', 'set_text', { style: { size: 90 } }], ['Shop now', 'set_text', { style: { lineHeight: 2 } }], ['Shop now', 'set_clip', { rotation: -6 }],
      ['logo.png', 'set_clip', { scale: 0.5 }], ['still.png', 'set_clip', { scale: 0.3 }],
    ] as const) {
      const { e, all, named, again } = closing();
      const card = () => all().filter(({ clip }) => clip.seat).map(({ clip: { transform, text, seat, name: called } }) => ({ called, transform, size: text?.style.size, height: text?.style.lineHeight, width: text?.width, seat }));
      const found = card();
      e.run(edit, { clipIds: [named(name).id], ...input });
      const [mine, noted] = [card(), Object.keys(e.seq.put ?? {})];
      expect(mine).not.toEqual(found);
      expect(noted).toEqual([named(name).id]);
      again();
      expect(card()).toEqual(mine);
    }
  });

  it('does not take for the work of somebody what the app has moved on the card by itself', () => {
    const { e, all, named } = closing();
    const places = () => all().filter(({ clip }) => clip.seat).map(({ clip }) => clip.transform.y);
    const before = places();
    e.run('set_text', { clipIds: [named('Shop now').id], text: 'Get two bottles and pay for only one of them today' });
    expect(places()).not.toEqual(before);
    expect(e.seq.put).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { roughBox, upright } from '../boxes';
import { makeAsset } from '../defaults';
import { endCardClips, endCardOf } from '../endCard';
import { undo } from '../history';
import { clipEnd, sequenceDuration } from '../timeline';
import type { Clip, Sequence } from '../types';
import { versionsOf } from '../versions';
import type { RunOptions } from './index';
import { Editor } from './testing';

const FPS = 30;
const GREEN = '#1f3a34';
const LOGO = makeAsset({ id: 'ast_logo', kind: 'image', name: 'logo.png', role: 'logo', hasAlpha: true, width: 1000, height: 400 });
type Shared = { from: string; done: { sequenceId: string; name: string; replaced: boolean; seconds: number }[]; left?: { sequenceId: string; name: string; reason: string }[] };

interface Card {
  seconds?: number;
  line?: string;
  button?: string;
  color?: string;
  /** On tracks of its own behind the last shot, and not on the main track. */
  behind?: boolean;
}

class Videos extends Editor {
  constructor(options: RunOptions = {}) {
    super(options);
    this.run('add_assets', { assets: [LOGO] });
    this.run('set_brand', { name: 'Halden', logoAssetId: LOGO.id, website: 'halden.co' });
  }
  /** Opens a new video with six seconds of film, and another title in it for each. */
  film(name: string, aspect = '9:16', seconds = 6): string {
    const { sequenceId } = this.run<{ sequenceId: string }>('create_sequence', { name, aspect, activate: true });
    this.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: seconds, fit: 'cover' });
    this.run('add_text', { text: `${name} is new`, at: 1, duration: 2 });
    return sequenceId;
  }
  /** Ends the open video with a card: its colour, the logo, a line and a button. */
  end({ seconds = 3, line = 'Free delivery', button = 'Shop now', color = GREEN, behind = false }: Card = {}): void {
    const at = sequenceDuration(this.seq) / FPS;
    if (behind) this.run('add_solid', { color, at, duration: seconds, role: 'overlay', mode: 'place' });
    else this.run('add_solid', { color, at, duration: seconds, role: 'main', mode: 'append' });
    const logo = this.run('add_clip', { assetId: LOGO.id, at, duration: seconds, role: 'overlay', mode: 'place', fit: 'contain' }).clipId;
    this.run('set_clip', { clipIds: [logo], y: -0.25, scale: 0.6 });
    this.run('add_text', { text: line, at, duration: seconds, preset: 'headline', y: 0 });
    if (button) this.run('add_text', { text: button, at, duration: seconds, preset: 'button', y: 0.2 });
  }
  of = (id: string): Sequence => this.project.sequences[id]!;
  card = (id: string) => endCardOf(this.project, this.of(id), this.options)!;
  /** What the end card of a video shows, from the lowest track up: name, start and end, place and size. */
  look = (id: string): unknown[] => endCardClips(this.card(id)).map((c) => [c.name, c.start, clipEnd(c), round(c.transform.x), round(c.transform.y), round(c.transform.scale)]);
  words = (id: string): string[] => this.card(id).parts.flatMap((p) => p.clip.text?.text ?? []);
  /** All that is not on the card. */
  rest = (id: string): Clip[] => {
    const own = new Set(endCardClips(this.card(id)).map((c) => c.id));
    return this.of(id).tracks.flatMap((t) => t.clips).filter((c) => !own.has(c.id));
  };
  share = (to: string[], more: object = {}): Shared => this.run<Shared>('share_end_card', { to, ...more });
}
const round = (n: number): number => Math.round(n * 1000) / 1000;

/** "One" and "Two" end with a card each, and "One" is open. */
function pair(two: Card = {}, one: Card = {}, options: RunOptions = {}): { e: Videos; one: string; two: string } {
  const e = new Videos(options);
  const first = e.film('One');
  e.end(one);
  const second = e.film('Two');
  e.end(two);
  e.run('activate_sequence', { sequenceId: first });
  return { e, one: first, two: second };
}

describe('the end card of a video', () => {
  it('is the last shot with what lies on it, or what goes on after the last shot', () => {
    const { e, one, two } = pair({ behind: true });
    expect(e.card(one)).toMatchObject({ seam: 180, end: 270, ground: [{ kind: 'solid' }] });
    expect(e.card(two)).toMatchObject({ seam: 180, end: 270, ground: [] });
    expect(e.card(one).parts.map((p) => p.clip.name)).toEqual(['logo.png', 'Free delivery', 'Shop now']);
    expect(e.card(two).parts.map((p) => p.clip.kind)).toEqual(['solid', 'image', 'text', 'text']);
    expect(e.rest(one).map((c) => c.name)).toEqual(['wide.mp4', 'One is new']);
  });

  it('is found when it was cut into pieces, and has the sound that comes with it', () => {
    const { e, one } = pair();
    e.run('split_clip', { at: 7, clipIds: [e.track('main').clips.at(-1)!.id], alone: true });
    e.run('add_clip', { assetId: 'ast_voice', at: 5.8, from: 0, to: 0.5, role: 'sfx' });
    e.run('add_clip', { assetId: 'ast_voice', at: 6.5, from: 1, to: 2, role: 'voice' });
    expect(e.card(one).ground).toHaveLength(2);
    expect(e.card(one)).toMatchObject({ seam: 180, end: 270, sounds: [{ track: { role: 'sfx' }, clip: { start: 174 } }] });
  });

  it('comes over the end of the film with a logo or a button, while somebody is still talking', () => {
    const e = new Videos();
    const id = e.film('One');
    expect(e.card(id)).toBeNull();
    e.run('add_text', { text: 'Bye', at: 4, duration: 2 });
    expect(e.card(id)).toBeNull();
    e.run('add_text', { text: 'Shop now', at: 4, duration: 2, preset: 'button', y: 0.2 });
    expect(e.card(id)).toMatchObject({ ground: [], seam: 180, end: 180 });
    expect(e.words(id)).toEqual(['Bye', 'Shop now']);
    // One that is there all the time belongs to the whole video.
    const corner = e.run('add_clip', { assetId: LOGO.id, at: 0, duration: 6, role: 'overlay', mode: 'place' }).clipId;
    expect(e.card(id).parts.map((p) => p.clip.id)).not.toContain(corner);
  });

  it('can be a film or a picture that is called so, or that is the end card of another video', () => {
    const e = new Videos();
    for (const [asset, name] of [['ast_out', 'brand_Outro-v2.mp4'], ['ast_end', 'Endcard final.png'], ['ast_tend', 'weekend cards.png']] as const) e.run('add_assets', { assets: [{ ...(name.endsWith('mp4') ? e.project.assets.ast_tall! : e.project.assets.ast_still!), id: asset, name }] });
    const ends = (assetId: string) => {
      const id = e.film(assetId);
      e.run('add_clip', { assetId, duration: 2, role: 'main' });
      return id;
    };
    expect(e.card(ends('ast_out'))).toMatchObject({ seam: 180, end: 240, ground: [{ assetId: 'ast_out' }] });
    expect(e.card(ends('ast_end'))).toMatchObject({ seam: 180, end: 240 });
    const plain = ends('ast_tend');
    expect(e.card(plain)).toBeNull();
    expect(endCardOf(e.project, e.of(plain), { like: new Set(['ast_tend']) })).toMatchObject({ seam: 180 });
  });
});

describe('one end card for many videos', () => {
  it('takes the place of the one there, and everything else stays as it is', () => {
    const { e, one, two } = pair({ line: 'Order today', seconds: 2 });
    const rest = e.rest(two);
    const logo = e.card(one).parts[0]!.clip;
    e.run('set_clip', { clipIds: [logo.id], scale: 0.9 });
    const before = e.project;
    expect(e.share([two])).toMatchObject({ from: one, done: [{ sequenceId: two, name: 'Two', replaced: true, seconds: 9 }] });
    expect(e.look(two)).toEqual(e.look(one));
    expect(e.rest(two)).toEqual(rest);
    expect(e.of(one)).toBe(before.sequences[one]);
    expect(e.seq.id).toBe(one);
    const ids = (id: string) => endCardClips(e.card(id)).map((c) => c.id);
    expect(ids(two).filter((id) => ids(one).includes(id))).toEqual([]);
    expect(undo(e.project, e.history)!.project.sequences[two]).toEqual(before.sequences[two]);
  });

  it('goes from the main track to tracks above it and back, and comes after the last shot where there is none', () => {
    const { e, one, two } = pair({ behind: true });
    e.share([two]);
    expect(e.card(two).ground).toHaveLength(1);
    expect(e.of(two).tracks.find((t) => t.role === 'main')!.clips.map((c) => [c.start, clipEnd(c)])).toEqual([[0, 180], [180, 270]]);
    const three = e.film('Three', '9:16', 4);
    e.end({ behind: true, line: 'Last days' });
    e.run('share_end_card', { from: three, to: [one, two] });
    expect(e.card(one)).toMatchObject({ ground: [], seam: 180, end: 270 });
    expect(e.look(one).slice(1)).toEqual(e.look(two).slice(1));
    expect(e.words(one)).toEqual(['Last days', 'Shop now']);
    const bare = e.film('Bare', '9:16', 4);
    expect(e.share([bare], { from: one }).done).toMatchObject([{ replaced: false, seconds: 7 }]);
    expect(e.words(bare)).toEqual(['Last days', 'Shop now']);
    expect(e.of(bare).tracks.find((t) => t.role === 'main')!.clips).toHaveLength(1);
  });

  it('takes the place of the last shot where somebody says so', () => {
    const { e, one } = pair();
    const bare = e.film('Bare', '9:16', 4);
    e.run('add_clip', { assetId: 'ast_still', duration: 2, role: 'main' });
    const shots = () => e.of(bare).tracks.find((t) => t.role === 'main')!.clips.map((c) => [c.name, c.start, clipEnd(c)]);
    e.share([bare], { from: one, instead: [bare] });
    expect(shots()).toEqual([['wide.mp4', 0, 120], ['Colour #1f3a34', 120, 210]]);
  });

  it('is fitted to another shape, with everything inside of the frame', () => {
    const { e, one } = pair();
    for (const aspect of ['1:1', '4:5', '16:9']) {
      const id = e.film(aspect, aspect);
      e.end({ line: 'Something else' });
      e.share([id], { from: one });
      const { width, height } = e.of(id);
      expect(e.words(id)).toEqual(['Free delivery', 'Shop now']);
      for (const { clip } of e.card(id).parts) {
        const box = upright(roughBox(e.project, e.of(id), clip)!);
        expect(Math.abs(box.cy - height / 2) + box.height / 2, `${aspect} ${clip.name}`).toBeLessThan(height / 2);
        expect(Math.abs(box.cx - width / 2) + box.width / 2, `${aspect} ${clip.name}`).toBeLessThan(width / 2);
      }
      const ground = upright(roughBox(e.project, e.of(id), e.card(id).ground[0]!)!);
      expect([ground.width, ground.height]).toEqual([width, height]);
    }
  });

  it('does not stay for a voice that is switched off, and nothing of that goes on behind it', () => {
    const { e, two } = pair();
    e.run('activate_sequence', { sequenceId: two });
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', at: 2, from: 2, to: 16, role: 'voice', part: 'sound' });
    e.run('set_clip', { clipIds: [clipId], enabled: false });
    expect(sequenceDuration(e.of(two))).toBe(480);
    e.run('activate_sequence', { sequenceId: Object.keys(e.project.sequences).find((id) => e.of(id).name === 'One')! });
    expect(e.share([two]).done).toMatchObject([{ seconds: 9 }]);
    expect(sequenceDuration(e.of(two))).toBe(270);
  });

  it.each([1, 58, 89])('stays for a voice also when it was cut %i frames in', (frames) => {
    const { e, one, two } = pair();
    e.run('activate_sequence', { sequenceId: two });
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 11, role: 'voice', part: 'sound' });
    e.run('activate_sequence', { sequenceId: one });
    e.run('split_clip', { clipIds: endCardClips(e.card(one)).map((c) => c.id), at: 6 + frames / FPS });
    e.share([two]);
    // Four tenths of a second after the last word. Only the last piece of each layer is longer for it.
    expect(sequenceDuration(e.of(two))).toBe(342);
    for (const track of e.of(two).tracks) track.clips.slice(1).forEach((clip, i) => expect(clip.start).toBeGreaterThanOrEqual(clipEnd(track.clips[i]!)));
  });

  it('lasts as long as the first one, or until the voice has ended, with the music and the bar to its end', () => {
    const { e, one, two } = pair();
    e.run('activate_sequence', { sequenceId: two });
    e.run('add_clip', { assetId: 'ast_music', at: 0, duration: 9, role: 'music' });
    const bar = e.run('add_shape', { shape: 'progress', at: 0, duration: 9, y: -0.45, width: 1, height: 0.01 }).clipId;
    e.run('add_adjustment', { at: 0, duration: 9 });
    e.run('activate_sequence', { sequenceId: one });
    e.run('trim_clip', { clipId: e.track('main').clips.at(-1)!.id, lasts: 5 });
    const last = (role: string) => clipEnd(e.of(two).tracks.find((t) => t.role === role)!.clips.at(-1)!);
    const over = (kind: string) => clipEnd(e.rest(two).find((c) => c.kind === kind)!);
    const ends = () => [last('main'), last('music'), over('shape'), over('adjustment'), ...new Set(e.card(two).parts.map((p) => clipEnd(p.clip)))];
    e.share([two]);
    expect(ends()).toEqual([330, 330, 330, 330, 330]);
    // The bar stays above the card.
    const row = (id: string) => e.of(two).tracks.findIndex((t) => t.clips.some((c) => c.id === id));
    expect(row(bar)).toBeGreaterThan(Math.max(...e.card(two).parts.map((p) => row(p.clip.id))));
    e.run('activate_sequence', { sequenceId: two });
    e.run('add_clip', { assetId: 'ast_voice', at: 7, role: 'voice' });
    e.share([two], { from: one });
    expect(last('voice')).toBe(390);
    expect(ends()).toEqual([402, 402, 402, 402, 402]);
  });

  it('has nothing behind it when it is shorter than the old one, and says which title went with that', () => {
    const { e, one, two } = pair({ seconds: 4 }, { seconds: 2 });
    e.run('activate_sequence', { sequenceId: two });
    const rain = e.run('add_clip', { assetId: 'ast_music', at: 0, from: 0, to: 9.5, role: 'sfx' }).clipId;
    e.run('add_clip', { assetId: 'ast_music', at: 0, from: 0, to: 9, role: 'music' });
    e.run('add_text', { text: 'Until *Sunday*', at: 5, duration: 4 });
    const badge = e.run('add_text', { text: 'New', at: 1, duration: 8 }).clipId;
    e.run('activate_sequence', { sequenceId: one });
    e.share([two]);
    expect(e.card(two)).toMatchObject({ seam: 180, end: 240 });
    expect(sequenceDuration(e.of(two))).toBe(240);
    expect(e.lastNotes).toEqual(['"Two": "Until Sunday" went on into the old card, and is gone with it.']);
    expect(e.rest(two).filter((c) => c.kind !== 'video').map((c) => [c.name, clipEnd(c)])).toEqual([['Two is new', 90], ['New', 240], ['music.mp3', 240], ['music.mp3', 240]]);
    expect(e.rest(two).map((c) => c.id)).toEqual(expect.arrayContaining([rain, badge]));
  });

  it('leaves the line in one piece that names who made the music, when it gets shorter', () => {
    const { e, one, two } = pair({ seconds: 5 }, { seconds: 2 });
    e.project = { ...e.project, assets: { ...e.project.assets, ast_music: { ...e.project.assets.ast_music!, rights: { source: 'ccMixter', author: 'Nia Roelofs', license: 'CC BY 3.0' } } } };
    e.run('activate_sequence', { sequenceId: two });
    const credit = e.run('add_text', { text: 'Music: Nia Roelofs', at: 8.5, duration: 2.5, y: 0.42 }).clipId;
    e.run('activate_sequence', { sequenceId: one });
    e.share([two]);
    const { start, duration } = e.rest(two).find((c) => c.id === credit)!;
    expect([start, duration]).toEqual([165, 75]);
  });

  it('takes nothing of the film with it when the card is given again', () => {
    for (const behind of [true, false]) {
      const e = new Videos();
      const one = e.film('One');
      if (behind) e.end({ seconds: 2 });
      else for (const text of ['Free delivery', 'Shop now']) e.run('add_text', { text, at: 4.5, duration: 1.5, preset: text === 'Shop now' ? 'button' : 'headline', y: text === 'Shop now' ? 0.2 : 0 });
      const two = e.film('Two', '9:16', 4);
      // Its last shot is as short as the card.
      e.run('add_clip', { assetId: 'ast_wide', from: 20, to: 22, mode: 'append', part: 'picture' });
      const own = [
        e.run('add_text', { text: 'Ends on Sunday', at: 4.8, duration: 1.2, y: -0.4 }).clipId,
        e.run('add_clip', { assetId: 'ast_voice', at: 5.6, from: 0, to: 0.4, role: 'sfx' }).clipId,
        e.of(two).tracks.find((t) => t.role === 'main')!.clips.at(-1)!.id,
      ];
      e.run('activate_sequence', { sequenceId: one });
      for (let i = 0; i < 3; i++) e.share([two]);
      const there = e.of(two).tracks.flatMap((t) => t.clips.map((c) => c.id));
      expect(own.filter((id) => !there.includes(id)), behind ? 'behind the film' : 'over its end').toEqual([]);
      expect(e.words(two)).toEqual(['Free delivery', 'Shop now']);
      // What somebody adds to the card later is a part of it.
      e.run('activate_sequence', { sequenceId: two });
      e.run('add_text', { text: 'Only online', at: behind ? 6.2 : 4.6, duration: behind ? 1.8 : 1.4, y: 0.4 });
      expect(e.words(two)).toContain('Only online');
    }
  });

  it('says once where the music is not long enough, with the names', () => {
    const { e, one, two } = pair();
    const three = e.film('Three');
    e.end();
    for (const id of [two, three]) {
      e.run('activate_sequence', { sequenceId: id });
      e.run('add_clip', { assetId: 'ast_music', at: 0, from: 21, to: 30, role: 'music' });
    }
    e.run('activate_sequence', { sequenceId: one });
    e.run('trim_clip', { clipId: e.track('main').clips.at(-1)!.id, lasts: 5 });
    e.share([two, three]);
    expect(e.lastNotes).toEqual(['"Two" and "Three": The music ends before the video now, because its file is over. "Cut music to fit" plays a part of it again, on the beat.']);
  });

  it('lets music whose file is over play a part of itself again, where that is wanted', () => {
    const { e, one, two } = pair();
    // The song is over at 28, and the four seconds before 26 can be played twice.
    const repeats = { end: 28, fades: 27.5, bar: 4, one: 0, places: [{ a: 22, b: 26, likeness: 1, same: 1 }] };
    const { ast_music } = e.project.assets;
    e.project = { ...e.project, assets: { ...e.project.assets, ast_music: { ...ast_music!, beats: Array.from({ length: 56 }, (_, i) => i * 0.5), repeats } } };
    e.run('activate_sequence', { sequenceId: two });
    e.run('add_clip', { assetId: 'ast_music', at: 0, from: 21, to: 30, role: 'music' });
    e.run('activate_sequence', { sequenceId: one });
    e.run('trim_clip', { clipId: e.track('main').clips.at(-1)!.id, lasts: 5 });
    const songs = () => e.of(two).tracks.find((t) => t.role === 'music')!.clips;
    const before = e.project;
    e.share([two]);
    expect(songs().map((c) => clipEnd(c))).toEqual([270]);
    e.project = before;
    e.share([two], { music: 'fit' });
    expect(songs().map((c) => [c.start, clipEnd(c), round(c.sourceIn)])).toEqual([[0, 149, 21], [149, 330, 21.967]]);
    expect(e.lastNotes).toEqual([]);
    // The one it comes from may have got its longer card before anybody thought of the music.
    e.share([one], { from: two });
    const mine = e.run<{ clipId: string }>('add_clip', { assetId: 'ast_music', at: 0, from: 21, to: 30, role: 'music' }).clipId;
    expect(clipEnd(e.clip(mine))).toBe(270);
    e.share([two], { music: 'fit' });
    expect(e.track('music').clips.map((c) => [c.start, clipEnd(c)])).toEqual([[0, 149], [149, 330]]);
    // Music that is over before the card comes was never meant to last.
    e.run('delete_clips', { clipIds: e.track('music').clips.map((c) => c.id), ripple: 'none' });
    e.run('add_clip', { assetId: 'ast_music', at: 0, from: 25, to: 30, role: 'music' });
    e.share([two], { music: 'fit' });
    expect(e.track('music').clips.map((c) => [c.start, clipEnd(c)])).toEqual([[0, 150]]);
  });

  it('says so when the music is over before the card is, although all was done that nobody hears', () => {
    const { e, one, two } = pair();
    const { ast_music } = e.project.assets;
    e.project = { ...e.project, assets: { ...e.project.assets, ast_music: { ...ast_music!, beats: Array.from({ length: 60 }, (_, i) => i * 0.5), repeats: { end: 30, fades: 29.5, bar: 4, one: 0, places: [] } } } };
    e.run('trim_clip', { clipId: e.track('main').clips.at(-1)!.id, lasts: 4 });
    e.run('activate_sequence', { sequenceId: two });
    e.run('add_clip', { assetId: 'ast_music', at: 0, from: 21, to: 30, role: 'music' });
    e.share([two], { from: one, music: 'fit' });
    expect(clipEnd(e.track('music').clips[0]!)).toBe(275);
    expect(e.lastNotes).toEqual(['"Two": The music is still over 0.8 seconds before the card is. No part of it could be played again without being noticed.']);
  });

  it('leaves the line there that names who made the music, above the card, in the clear and readable', () => {
    const { e, one, two } = pair({ color: '#ffffff', button: '' }, { color: '#101010' });
    e.project = { ...e.project, assets: { ...e.project.assets, ast_music: { ...e.project.assets.ast_music!, rights: { source: 'ccMixter', author: 'Nia Roelofs', license: 'CC BY 3.0' } } } };
    const credit = (id: string) => e.of(id).tracks.flatMap((track, row) => track.clips.filter((c) => c.name.startsWith('Music:')).map((clip) => ({ clip, row })))[0];
    e.run('activate_sequence', { sequenceId: two });
    e.run('add_text', { text: 'Music: Dawn by Nia Roelofs, CC BY 3.0 (edited)', at: 6.5, duration: 2, y: 0.2, style: { size: 26, fill: '#101010' } });
    e.run('activate_sequence', { sequenceId: one });
    const { y } = credit(two)!.clip.transform;
    expect(e.words(two)).toEqual(['Free delivery']);
    e.share([two], { from: one });
    expect(e.words(two)).toEqual(['Free delivery', 'Shop now']);
    const { clip, row } = credit(two)!;
    expect([clip.start, clipEnd(clip)]).toEqual([195, 255]);
    expect(row).toBeGreaterThan(Math.max(...e.card(two).parts.map((p) => e.of(two).tracks.indexOf(p.track))));
    // The button stands where it was, and black on black says nothing.
    expect(Math.abs(clip.transform.y - y)).toBeGreaterThan(0.03);
    expect(clip.text!.style.fill).not.toBe('#101010');
    // Another video may have another song.
    e.share([one], { from: two });
    expect(credit(one)).toBeUndefined();
  });

  it('stands below the captions of somebody who is still talking', () => {
    const words = 'We made it for you. Get yours today'.split(' ').map((text, i) => ({ text, start: i + 0.1, end: i + 0.9 }));
    const { e, one, two } = pair({}, { color: '#d8562a' }, { transcripts: { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words } } });
    e.run('activate_sequence', { sequenceId: two });
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 8, role: 'voice', mode: 'place' });
    e.run('add_captions', {});
    e.share([two], { from: one });
    const { tracks } = e.of(two);
    const captions = tracks.findIndex((t) => t.captionStyle);
    expect(clipEnd(tracks[captions]!.clips.at(-1)!)).toBeGreaterThan(220);
    expect(Math.max(...e.card(two).parts.map((p) => tracks.indexOf(p.track)))).toBeLessThan(captions);
  });

  it('is the whole card where there was none, and what is said and written in a shot that makes room for it goes too', () => {
    const heard = (assetId: string, line: string) => ({ [assetId]: { assetId, language: 'en', provider: 'test', words: line.split(' ').map((text, i) => ({ text, start: i * 0.7 + 0.1, end: i * 0.7 + 0.6 })) } });
    const e = new Videos({ transcripts: { ...heard('ast_wide', 'We made it for you.'), ...heard('ast_tall', 'Get yours today.') } });
    const talk = e.film('Talk', '9:16', 3.4);
    e.run('add_clip', { assetId: 'ast_tall', at: 3.4, from: 0, to: 2.6 });
    e.run('add_captions', { maxWords: 3 });
    const captions = () => e.of(talk).tracks.find((t) => t.captionStyle)!.clips.map((c) => c.name);
    expect(captions()).toEqual(['We made it', 'for you.', 'Get yours', 'today.']);
    const one = e.film('One');
    e.end();
    const before = e.project;
    e.share([talk], { words: 'own', instead: [talk] });
    expect(e.words(talk)).toEqual(['Free delivery', 'Shop now']);
    expect(e.card(talk)).toMatchObject({ seam: 102, end: 192 });
    expect(captions()).toEqual(['We made it', 'for you.']);
    expect(e.lastNotes).toEqual(['"Talk": What was said there goes too: "Get yours today."']);
    // Behind the last shot nothing is lost.
    e.project = before;
    e.share([talk], { from: one });
    expect(captions()).toHaveLength(4);
    expect(e.lastNotes).toEqual([]);
  });

  it('keeps the words there when only the look is wanted, whatever they say', () => {
    const { e, one, two } = pair({ line: 'Two for one', button: 'Order today', color: '#ffffff' });
    const buttonOf = (id: string) => e.card(id).parts.find((p) => p.clip.text?.style.box.mode === 'block')!.clip;
    e.run('set_clip', { clipIds: [e.card(one).parts[0]!.clip.id], scale: 0.9 });
    e.run('set_text', { clipIds: [buttonOf(one).id], style: { fill: '#000000', box: { color: '#ffd400' } } });
    e.share([two], { words: 'own' });
    expect(e.words(two)).toEqual(['Two for one', 'Order today']);
    expect(buttonOf(two)).toMatchObject({ name: 'Order today', text: { style: { box: { color: '#ffd400' } } } });
    expect(e.card(two).parts[0]!.clip.transform.scale).toBeCloseTo(0.9);
    expect(e.card(two).ground[0]!.fill).toBe(GREEN);
  });

  it('keeps the words of a card in another language, and leaves a video without one alone', () => {
    const { e, one, two } = pair({ line: 'Gratis Versand', button: 'Jetzt kaufen' });
    e.project = { ...e.project, sequences: { ...e.project.sequences, [two]: { ...e.of(two), language: 'de' } } };
    e.run('set_clip', { clipIds: [e.card(one).parts[0]!.clip.id], scale: 0.9 });
    e.share([two]);
    expect(e.words(two)).toEqual(['Gratis Versand', 'Jetzt kaufen']);
    const bare = e.film('Bare');
    e.project = { ...e.project, sequences: { ...e.project.sequences, [bare]: { ...e.of(bare), language: 'de' } } };
    expect(() => e.share([bare], { from: one })).toThrow('"Bare" has to stay as it is. It is in another language');
  });

  it('leaves out what is locked, and says so', () => {
    const { e, two } = pair();
    const three = e.film('Three');
    e.end();
    e.run('activate_sequence', { sequenceId: two });
    e.run('set_track', { trackId: e.track('main').id, locked: true });
    e.run('activate_sequence', { sequenceId: three });
    e.run('set_track', { trackId: e.track('main').id, aiLocked: true });
    const { one } = { one: Object.values(e.project.sequences).find((s) => s.name === 'One')!.id };
    expect(() => e.share([two], { from: one })).toThrow('"Two" has to stay as it is. Its track "Main" is locked.');
    const bare = e.film('Bare');
    const done = e.run<Shared>('share_end_card', { from: one, to: [two, three, bare] }, { actor: 'ai' });
    expect(done.done.map((d) => d.name)).toEqual(['Bare']);
    expect(done.left).toEqual([{ sequenceId: two, name: 'Two', reason: 'Its track "Main" is locked.' }, { sequenceId: three, name: 'Three', reason: 'Its track "Main" is protected from AI edits.' }]);
    expect(e.card(bare).ground[0]!.origin).toBe('ai');
  });

  it('takes sign-offs along as they are, also the one that lies over the film', () => {
    for (const way of ['calm', 'strip']) {
      const { e, two } = pair();
      const from = e.film(way);
      e.run('add_sign_off', { way, line: 'See you there' });
      const card = e.card(from);
      e.share([two], { from });
      expect(e.card(two).parts, way).toHaveLength(card.parts.length);
      expect(e.words(two), way).toEqual(e.words(from));
      expect(new Set(e.card(two).parts.map((p) => p.clip.groupId)).size, way).toBe(1);
      expect(sequenceDuration(e.of(two)), way).toBe(sequenceDuration(e.of(from)));
      expect(e.card(two).sounds, way).toHaveLength(card.sounds.length);
    }
  });

  it('puts the row of each copy on it, and keeps the columns of the original', () => {
    const { e, one } = pair({}, { line: 'Now $12' });
    const pattern = e.film('Pattern');
    e.end({ line: 'Now {Price}' });
    e.run('add_text', { text: 'The {Name}', at: 3, duration: 2 });
    const { sequences } = e.run<{ sequences: { sequenceId: string }[] }>('fill_table', { rows: [{ Name: 'Red one', Price: '$12' }, { Name: 'Blue one', Price: '$14' }] });
    const [red, blue] = sequences.map((s) => s.sequenceId) as [string, string];
    e.run('activate_sequence', { sequenceId: red });
    e.run('set_clip', { clipIds: [e.card(red).parts[0]!.clip.id], scale: 0.9 });
    e.share([blue, pattern, one]);
    expect([red, blue, one].map((id) => e.words(id)[0])).toEqual(['Now $12', 'Now $14', 'Now $12']);
    expect(e.card(pattern).parts[1]!.clip.text).toMatchObject({ text: 'Now $12', pattern: 'Now {Price}' });
    expect([red, blue, pattern].map((id) => e.card(id).parts[0]!.clip.transform.scale)).toEqual([0.9, 0.9, 0.9]);
    // One that never knew the table takes its place for it away, and that is said.
    e.share([pattern], { from: one });
    expect(e.lastNotes).toEqual(['"Pattern": Its end card had a place for {Price}, which a table fills in. This one has none.']);
  });

  it('keeps what was said about the old card with the new one', () => {
    const { e, two } = pair({ line: 'Order today' });
    const text = 'The logo is too small';
    e.project = { ...e.project, sequences: { ...e.project.sequences, [two]: { ...e.of(two), markers: [{ id: 'mrk_a', at: 200, duration: 0, name: '', color: 'red', kind: 'feedback', feedback: { text, by: 'Ana', at: 1 } }] as unknown as Sequence['markers'] } } };
    e.share([two]);
    expect(e.of(two).markers).toMatchObject([{ at: 200, feedback: { text } }]);
    expect(e.of(two).markers[0]!.feedback!.gone).toBeUndefined();
  });
});

describe('versions of a video that all get a new end card', () => {
  /** Two ads with a card, each in two shapes. */
  function shapes() {
    const { e, one, two } = pair();
    const square = (sequenceId: string, name: string) => e.run<{ sequenceId: string }>('duplicate_sequence', { sequenceId, name, aspect: '1:1', activate: false }).sequenceId;
    const [first, second] = [square(one, 'One 1:1'), square(two, 'Two 1:1')];
    const step = (from: string, seq: string) => versionsOf(e.project, e.of(from)).find((v) => v.seq.id === seq)!.step;
    return { e, one, two, first, second, step };
  }

  it('are up to date with their original afterwards, and nobody has worked on them', () => {
    const { e, one, two, first, second, step } = shapes();
    e.run('set_clip', { clipIds: [e.card(one).parts[0]!.clip.id], scale: 0.9 });
    e.run('trim_clip', { clipId: e.track('main').clips.at(-1)!.id, lasts: 4 });
    expect([step(one, first), step(two, second)]).toEqual(['behind', 'same']);
    e.share([first, two, second]);
    expect([step(one, first), step(two, second)]).toEqual(['same', 'same']);
    expect([first, second].map((id) => e.of(id).built?.worked)).toEqual([undefined, undefined]);
    expect(e.card(first).end).toBe(300);
  });

  it('count as up to date too when the music was cut to last as long as the card', () => {
    const { e, one, first, step } = shapes();
    e.run('add_clip', { assetId: 'ast_music', at: 0, duration: 9, role: 'music' });
    e.run('update_versions', { to: [first], part: 'all' });
    expect(step(one, first)).toBe('same');
    e.run('trim_clip', { clipId: e.track('main').clips.at(-1)!.id, lasts: 4 });
    const music = e.track('music').clips[0]!.id;
    e.run('split_clip', { at: 5, clipIds: [music] });
    expect(step(one, first)).toBe('behind');
    e.share([first]);
    expect(step(one, first)).toBe('same');
    e.run('trim_clip', { clipId: e.track('main').clips.at(-1)!.id, lasts: 3 });
    e.run('set_audio', { clipIds: [music], volume: 0.3 });
    e.share([first]);
    expect(step(one, first)).toBe('behind');
  });

  it('say nothing about each other when they differ only in how they open', () => {
    const e = new Videos();
    const one = e.film('One');
    e.run('split_clip', { at: 2 });
    e.run('set_clip', { clipIds: [e.track('main').clips[0]!.id], beat: 'hook' });
    e.end();
    const two = e.run<{ sequenceId: string }>('duplicate_sequence', { name: 'Two', activate: true }).sequenceId;
    e.run('slip_clip', { clipId: e.track('main').clips[0]!.id, by: 10 });
    e.run('activate_sequence', { sequenceId: one });
    const steps = () => [[one, two], [two, one]].map(([from, seq]) => versionsOf(e.project, e.of(from!)).find((v) => v.seq.id === seq)!).map((v) => `${v.part} ${v.step}`);
    expect(steps()).toEqual(['body same', 'body same']);
    e.run('set_clip', { clipIds: [e.card(one).parts[0]!.clip.id], scale: 0.9 });
    expect(steps()).toEqual(['body behind', 'body other']);
    e.share([two]);
    expect(steps()).toEqual(['body same', 'body same']);
    // What somebody has done to the story of one of them is still only there.
    e.run('activate_sequence', { sequenceId: two });
    e.run('set_text', { clipIds: [e.rest(two).findLast((c) => c.text)!.id], text: 'Two is newer' });
    e.run('activate_sequence', { sequenceId: one });
    e.run('set_clip', { clipIds: [e.card(one).parts[0]!.clip.id], scale: 0.8 });
    e.share([two]);
    expect(steps()).toEqual(['body other', 'body behind']);
  });

  it('get a change of the same words on the card without falling behind, whatever else says them', () => {
    const e = new Videos();
    const one = e.film('One');
    e.run('split_clip', { at: 2 });
    e.run('set_clip', { clipIds: [e.track('main').clips[0]!.id], beat: 'hook' });
    e.end({ line: 'Only $12' });
    const two = e.run<{ sequenceId: string }>('duplicate_sequence', { name: 'Two', activate: true }).sequenceId;
    e.run('add_text', { text: 'What costs $12?', at: 0, duration: 1 });
    e.run('replace_words', { find: '$12', replace: '$14', everywhere: true });
    expect([one, two].map((id) => e.words(id)[0])).toEqual(['Only $14', 'Only $14']);
    expect(versionsOf(e.project, e.of(two)).find((v) => v.seq.id === one)).toMatchObject({ part: 'body', step: 'same' });
  });

  it('are other videos when their card keeps words of its own', () => {
    const { e, one, first, step } = shapes();
    e.run('activate_sequence', { sequenceId: first });
    e.run('set_text', { clipIds: [e.card(first).parts[1]!.clip.id], text: 'Only today' });
    e.run('activate_sequence', { sequenceId: one });
    e.run('set_clip', { clipIds: [e.card(one).parts[0]!.clip.id], scale: 0.9 });
    e.share([first], { words: 'own' });
    expect(e.words(first)[0]).toBe('Only today');
    expect(step(one, first)).toBe('behind');
    // With the same words it is the same card.
    e.share([first]);
    e.share([first], { words: 'own' });
    expect(step(one, first)).toBe('same');
  });

  it('know it also when nobody has noted yet what they were made from', () => {
    const { e, one, two, first, second, step } = shapes();
    const sequences = Object.fromEntries(Object.entries(e.project.sequences).map(([id, { built: _built, edition: _edition, ...seq }]) => [id, seq]));
    e.project = { ...e.project, sequences };
    e.run('set_clip', { clipIds: [e.card(one).parts[0]!.clip.id], scale: 0.9 });
    e.share([first, two, second]);
    expect([step(one, first), step(two, second)]).toEqual(['same', 'same']);
  });

  it('stay behind where something else has changed as well', () => {
    const { e, one, first, step } = shapes();
    e.run('set_clip', { clipIds: [e.card(one).parts[0]!.clip.id], scale: 0.9 });
    e.run('set_text', { clipIds: [e.rest(one).find((c) => c.text)!.id], text: 'One is newer' });
    e.run('set_clip', { clipIds: [e.card(one).parts[0]!.clip.id], scale: 0.8 });
    e.share([first]);
    expect(step(one, first)).toBe('behind');
  });
});

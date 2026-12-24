import { describe, expect, it } from 'vitest';
import { roughBox, upright } from '../boxes';
import { makeAsset } from '../defaults';
import { refScale } from '../layout';
import { clearOf } from '../readyScenes';
import { allClips } from '../timeline';
import type { Clip, Sequence } from '../types';
import { clone } from '../util';
import { Editor } from './testing';

const LOGO = makeAsset({ id: 'ast_logo', kind: 'image', name: 'logo.png', width: 1400, height: 520, hasAlpha: true, role: 'logo', status: 'ready' });

/** Where things stand, by name: in reference pixels from the middle of the frame. */
function places(e: Editor, seq: Sequence = e.seq): Record<string, { x: number; y: number; width: number; height: number; top: number; bottom: number }> {
  const ref = refScale(seq);
  return Object.fromEntries(allClips(seq).filter(({ clip }) => clip.kind !== 'audio').map(({ clip }) => {
    const box = upright(roughBox(e.project, seq, clip)!);
    const [y, height] = [(box.cy - seq.height / 2) / ref, box.height / ref];
    return [clip.name, { x: (box.cx - seq.width / 2) / ref, y, width: box.width / ref, height, top: y - height / 2, bottom: y + height / 2 }];
  }));
}

const gaps = (all: ReturnType<typeof places>, names: readonly string[]): number[] => names.slice(1).map((name, i) => all[name]!.top - all[names[i]!]!.bottom);
const near = (a: readonly number[], b: readonly number[], by = 2) => a.forEach((v, i) => expect(Math.abs(v - b[i]!), `${v} and ${b[i]}`).toBeLessThan(by));
function inShape(e: Editor, aspect: string): Sequence {
  const { sequenceId } = e.run<{ sequenceId: string }>('duplicate_sequence', { aspect, activate: false });
  return e.project.sequences[sequenceId]!;
}

const PARTS = ['Logo', 'Offer', 'Address', 'Small print', 'Button'];
/** A closing card that somebody made themselves, with everything where they wanted it. */
function byHand(aspect = '9:16') {
  const e = new Editor();
  e.run('add_assets', { assets: [LOGO] });
  e.run('set_sequence', { aspect });
  e.run('add_solid', { color: '#203a35', at: 0, duration: 4, role: 'overlay' });
  const { clipId: logo } = e.run('add_clip', { assetId: LOGO.id, at: 0, duration: 4, role: 'overlay', fit: 'contain' });
  e.run('set_clip', { clipIds: [logo], name: 'Logo', scale: 0.7, x: 0, y: -0.284 });
  for (const [name, text, y, size] of [['Offer', 'Free shipping on the first pack until 31 January', -0.15, 60], ['Address', 'brisk.example', -0.082, 34], ['Small print', 'Contains 180 mg caffeine per can', -0.035, 44], ['Button', 'Shop now', 0.037, 64]] as const) {
    const { clipId } = e.run('add_text', { text, at: 0, duration: 4, preset: 'headline', y, style: { size, ...(name === 'Button' ? { box: { mode: 'block', color: '#d9572b', paddingX: 60, paddingY: 30, radius: 200 } } : {}) } });
    e.run('set_clip', { clipIds: [clipId], name });
  }
  return e;
}

describe('a card that somebody laid out themselves', () => {
  it('stays in one piece in every shape, and comes back as it was', () => {
    const e = byHand();
    const before = places(e);
    expect(gaps(before, PARTS).every((gap) => gap > 0)).toBe(true);
    for (const aspect of ['4:5', '1:1', '16:9', '2:3']) {
      const seq = inShape(e, aspect);
      const now = places(e, seq);
      for (const name of PARTS) {
        near([now[name]!.width, now[name]!.height], [before[name]!.width, before[name]!.height]);
        expect(Math.abs(now[name]!.x), `${name} in ${aspect}`).toBeLessThan(12);
      }
      // Where the frame is low, the largest gap gives way first.
      gaps(now, PARTS).forEach((gap, i) => {
        expect(gap, `${PARTS[i]} in ${aspect}`).toBeGreaterThanOrEqual(Math.min(gaps(before, PARTS)[i]!, 40) - 2);
        expect(gap).toBeLessThan(gaps(before, PARTS)[i]! + 2);
      });
      const room = clearOf(e.project, seq, { start: 0, duration: 120 }, seq);
      expect(now.Logo!.top).toBeGreaterThan(room.top - 1);
      expect(now.Button!.bottom).toBeLessThan(room.bottom + 1);
    }
    e.run('activate_sequence', { sequenceId: Object.values(e.project.sequences).find((s) => s.width === 1080 && s.height === 1350)!.id });
    const back = places(e, inShape(e, '9:16'));
    near(gaps(back, PARTS), gaps(before, PARTS));
    near(PARTS.map((name) => back[name]!.width), PARTS.map((name) => before[name]!.width));
  });

  it('stays in one piece where it is pasted into a timeline of another shape', () => {
    const e = byHand();
    const before = places(e);
    const from = clone(e.seq);
    e.run('create_sequence', { name: 'Square', aspect: '1:1', activate: true });
    e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 6 });
    e.run('paste_clips', { from, at: 2 });
    expect(e.lastNotes).toEqual([]);
    const now = places(e);
    near(gaps(now, PARTS), gaps(before, PARTS));
    near(PARTS.map((name) => now[name]!.width), PARTS.map((name) => before[name]!.width));
    const film = allClips(e.seq).find(({ clip }) => clip.assetId === 'ast_wide')!.clip;
    expect(film.transform).toMatchObject({ x: 0, y: 0, scale: 1 });
  });

  it('gets smaller as a whole when there is no room for it otherwise', () => {
    const e = byHand();
    for (const [name, y] of [['Logo', -0.3], ['Offer', -0.12], ['Address', 0], ['Small print', 0.06], ['Button', 0.16]] as const) {
      const clip = allClips(e.seq).find((c) => c.clip.name === name)!.clip;
      e.run('set_clip', { clipIds: [clip.id], y, scale: clip.transform.scale * 1.45 });
    }
    const before = places(e);
    const now = places(e, inShape(e, '16:9'));
    const by = now.Offer!.width / before.Offer!.width;
    expect(by).toBeLessThan(0.95);
    near(PARTS.map((name) => now[name]!.width / before[name]!.width), PARTS.map(() => by), 0.02);
    expect(gaps(now, PARTS).every((gap) => gap > 10)).toBe(true);
  });
});

describe('over a film', () => {
  const film = (e: Editor) => { e.run('set_sequence', { aspect: '9:16' }); e.run('add_clip', { assetId: 'ast_tall', at: 0, from: 0, to: 5 }); };
  const title = (e: Editor, name: string, more: object) => { const { clipId } = e.run('add_text', { text: name, at: 0, duration: 4, preset: 'headline', ...more }); e.run('set_clip', { clipIds: [clipId], name }); return clipId; };

  it('a title and the line below it go together, and stay above what they stood above', () => {
    const e = new Editor();
    film(e);
    title(e, 'Two drops', { y: -0.24, style: { size: 90 } });
    title(e, 'and that is it', { y: -0.18, style: { size: 50 } });
    const before = places(e);
    for (const aspect of ['4:5', '1:1']) {
      const seq = inShape(e, aspect);
      const now = places(e, seq);
      near(gaps(now, ['Two drops', 'and that is it']), gaps(before, ['Two drops', 'and that is it']));
      // The film is as large as before, so what stands below the title is as far from the middle.
      const { top } = clearOf(e.project, seq, { start: 0, duration: 120 }, seq);
      expect(now['Two drops']!.top).toBeCloseTo(Math.max(top, before['Two drops']!.top), -1);
    }
  });

  it('a single title does so as well', () => {
    const e = new Editor();
    film(e);
    title(e, 'Two drops', { y: -0.24, style: { size: 70 } });
    const before = places(e)['Two drops']!;
    const now = places(e, inShape(e, '4:5'))['Two drops']!;
    expect(Math.abs(now.y - before.y)).toBeLessThan(3);
  });

  it('words stay on their label, and a line drawn below a word stays below it', () => {
    const e = new Editor();
    film(e);
    const { clipId: band } = e.run('add_shape', { shape: 'rect', at: 0, duration: 4, x: -0.2, y: 0.24, width: 0.4, height: 0.06, fill: '#111111' });
    e.run('set_clip', { clipIds: [band], name: 'Label' });
    const words = title(e, 'Lab tested', { y: 0.24, style: { size: 44 } });
    e.run('set_clip', { clipIds: [words], x: -0.2 });
    title(e, 'glow', { y: -0.2, style: { size: 110 } });
    const { clipId: mark } = e.run('add_mark', { mark: 'underline', at: 0, duration: 4, around: { x: 0, y: -0.2, width: 0.3, height: 0.05 } });
    e.run('set_clip', { clipIds: [mark], name: 'Line' });
    const before = places(e);
    for (const aspect of ['4:5', '1:1', '16:9']) {
      const now = places(e, inShape(e, aspect));
      const from = (all: typeof now, a: string, b: string) => [all[a]!.x - all[b]!.x, all[a]!.y - all[b]!.y, all[a]!.width, all[a]!.height];
      near(from(now, 'Lab tested', 'Label'), from(before, 'Lab tested', 'Label'), 3);
      near(from(now, 'Line', 'glow'), from(before, 'Line', 'glow'), 3);
    }
  });

  it('two titles far from each other go their own ways', () => {
    const e = new Editor();
    film(e);
    title(e, 'Up', { y: -0.3 });
    title(e, 'Down', { y: 0.2 });
    const now = places(e, inShape(e, '1:1'));
    expect(now.Up!.y).toBeLessThan(-250);
    expect(now.Down!.y).toBeGreaterThan(150);
  });
});

describe('a wide shot shown whole in an upright frame', () => {
  const shown = (scale: number) => {
    const e = new Editor();
    e.run('set_sequence', { aspect: '9:16' });
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 4, fit: 'contain' });
    e.run('set_clip', { clipIds: [clipId], scale });
    const film = (seq: Sequence): Clip => allClips(seq).find(({ clip }) => clip.kind === 'video')!.clip;
    return { e, film };
  };

  it('fills a frame that it would leave thin strips in, and no more than that', () => {
    const { e, film } = shown(2.05);
    const before = places(e)[film(e.seq).name]!;
    const upright = inShape(e, '4:5');
    const now = places(e, upright)[film(upright).name]!;
    expect(now.height).toBeCloseTo(1350, -1);
    expect(now.width / before.width).toBeLessThan(1.12);
    const wide = inShape(e, '16:9');
    expect(film(wide).transform.scale).toBeCloseTo(1, 2);
  });

  it('stays whole when nobody made it larger', () => {
    const { e, film } = shown(1);
    for (const aspect of ['4:5', '1:1', '16:9']) expect(film(inShape(e, aspect)).transform.scale).toBe(1);
  });
});

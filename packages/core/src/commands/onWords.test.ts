import { describe, expect, it } from 'vitest';
import { undo } from '../history';
import { exactFps } from '../time';
import { checkSequence, clipEnd } from '../timeline';
import { timelineWords } from '../transcripts';
import type { Clip, Transcript } from '../types';
import { CommandError } from './index';
import { Editor, seeded } from './testing';

/** A word every half second. */
const talk = (assetId: string, letter: string, count: number): Transcript => ({ assetId, language: 'en', provider: 'test', words: Array.from({ length: count }, (_, i) => ({ text: `${letter}${i}`, start: i * 0.5, end: i * 0.5 + 0.4 })) });
const transcripts = { ast_wide: talk('ast_wide', 'w', 120), ast_voice: talk('ast_voice', 'v', 12) };

/** Four parts of a talk, 6 seconds each, with captions of three words. */
function speech(closed = false): { e: Editor; ids: string[] } {
  const e = new Editor({ transcripts });
  const ids = [0, 6, 12, 18].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 6, mode: 'append' }).clipId);
  if (closed) e.run('keep_closed_up', { on: true });
  e.run('add_captions', { maxWords: 3 });
  return { e, ids };
}
const captions = (e: Editor): Clip[] => e.seq.tracks.filter((t) => t.role === 'captions').flatMap((t) => t.clips);
const pages = (e: Editor): string[] => captions(e).map((c) => `${c.name} ${c.start}-${clipEnd(c)}`);

/** Every word that has no caption, stands in one at another moment, or that nobody says. One in whose middle a cut is may be on either side of it. */
function wrong(e: Editor): string[] {
  const rate = exactFps(e.seq.fps);
  const clips = e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.assetId && c.speed && e.project.assets[c.assetId]!.hasAudio);
  const middle = (assetId: string, index: number) => transcripts[assetId as 'ast_wide'].words[index]!.start + 0.2;
  const onCut = (assetId: string, index: number) => clips.some((c) => c.assetId === assetId && [c.sourceIn, c.sourceIn + (c.duration / rate) * c.speed].some((edge) => Math.abs(edge - middle(assetId, index)) < 0.2));
  const shown = captions(e).flatMap((c) => c.caption!.words.map((w) => ({ ref: w.ref!, at: c.start / rate + Math.max(0, w.start), text: w.text })));
  const said = timelineWords(e.project, e.seq, transcripts);
  return [
    ...said.filter((w) => !onCut(w.assetId, w.index) && !shown.some((s) => s.ref === `${w.assetId}:${w.index}` && Math.abs(s.at - w.start) < 0.12)).map((w) => `${w.text} is said at ${w.start.toFixed(2)}`),
    ...shown.filter((s) => { const [assetId, index] = s.ref.split(':') as [string, string]; return !onCut(assetId, Number(index)) && !said.some((w) => w.assetId === assetId && w.index === Number(index)); }).map((s) => `nobody says ${s.text} at ${s.at.toFixed(2)}`),
  ];
}

describe('captions', () => {
  const edits: [string, (e: Editor, ids: string[]) => unknown][] = [
    ['a shot is taken out', (e, ids) => e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' })],
    ['only its track closes up', (e, ids) => e.run('delete_clips', { clipIds: [ids[1]], ripple: 'track' })],
    ['a shot leaves its gap', (e, ids) => e.run('delete_clips', { clipIds: [ids[1]] })],
    ['an end is trimmed', (e, ids) => e.run('trim_clip', { clipId: ids[0], endBy: -2, ripple: 'all' })],
    ['a beginning is trimmed', (e, ids) => e.run('trim_clip', { clipId: ids[1], startBy: 2, ripple: 'all' })],
    ['a beginning is trimmed and stays where it is', (e, ids) => e.run('trim_clip', { clipId: ids[1], startBy: 2 })],
    ['more of a shot is shown', (e, ids) => e.run('trim_clip', { clipId: ids[3], endBy: 2 })],
    ['a stretch is cut out', (e) => e.run('delete_ranges', { ranges: [{ start: 4, end: 9 }] })],
    ['a shot goes to the front', (e, ids) => e.run('move_clips', { clipIds: [ids[2]], to: 0, mode: 'insert' })],
    ['the last one goes further back', (e, ids) => e.run('move_clips', { clipIds: [ids[3]], by: 2 })],
    ['a shot is slipped', (e, ids) => e.run('slip_clip', { clipId: ids[1], by: 1 })],
    ['a cut is rolled', (e, ids) => e.run('roll_edit', { clipId: ids[1], by: 1 })],
    ['only the picture is cut later', (e, ids) => e.run('roll_edit', { clipId: ids[1], by: 1, alone: true })],
    ['only the picture is cut earlier', (e, ids) => e.run('roll_edit', { clipId: ids[2], by: -1, alone: true })],
    ['a shot is slid', (e, ids) => e.run('slide_clip', { clipId: ids[1], by: 1 })],
    ['a shot is faster', (e, ids) => e.run('set_speed', { clipId: ids[1], speed: 1.5 })],
    ['a shot is stretched', (e, ids) => e.run('stretch_clip', { clipId: ids[1], seconds: 5, ripple: 'all' })],
    ['everything is faster', (e) => e.run('set_pace', { by: 1.2 })],
    ['a picture is put in', (e) => e.run('add_clip', { assetId: 'ast_still', at: 7, duration: 2, role: 'main', mode: 'insert' })],
    ['a shot is heard a second time', (e, ids) => e.run('duplicate_clips', { clipIds: [ids[1]], at: 24 })],
    ['another part of the talk is put in', (e) => e.run('add_clip', { assetId: 'ast_wide', from: 40, to: 44, mode: 'append' })],
    ['a shot goes to the clipboard and comes back elsewhere', (e, ids) => {
      const from = { ...e.seq, markers: [], tracks: e.seq.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => c.id === ids[1]) })) };
      e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' });
      e.run('paste_clips', { from, at: 18 });
    }],
    ['a frame is held', (e, ids) => e.run('freeze_frame', { clipId: ids[1], at: 7, seconds: 1.5 })],
    ['a shot is cut in two and the halves change places', (e, ids) => { e.run('split_clip', { at: 8, clipIds: [ids[1]] }); e.run('move_clips', { clipIds: [ids[1]], to: 14, mode: 'insert' }); }],
  ];
  for (const closed of [false, true]) {
    it.each(edits)(`${closed ? 'over a track kept closed ' : ''}stay on their words when %s`, (_, edit) => {
      const { e, ids } = speech(closed);
      expect(wrong(e)).toEqual([]);
      const before = JSON.stringify(e.seq);
      const steps = e.history.past.length;
      edit(e, ids);
      expect(wrong(e)).toEqual([]);
      let state = { project: e.project, history: e.history };
      while (state.history.past.length > steps) state = undo(state.project, state.history)!;
      expect(JSON.stringify(state.project.sequences[e.seq.id])).toBe(before);
    });
  }

  it('stay on their words and leave the timeline whole, whatever is done one after the other', () => {
    let done = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const random = seeded(seed);
      const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
      const some = (from: number, to: number) => Math.round((from + random() * (to - from)) * 10) / 10;
      const { e } = speech(seed % 2 === 0);
      for (let step = 0; step < 6; step++) {
        const clip = pick(e.track('main').clips);
        const ripple = pick(['none', 'track', 'all']);
        const [name, input] = pick<[string, unknown]>([
          ['trim_clip', { clipId: clip.id, startBy: some(-1.5, 2), ripple }], ['trim_clip', { clipId: clip.id, endBy: some(-2, 1.5), ripple }], ['split_clip', { at: some(0, 24) }],
          ['move_clips', { clipIds: [clip.id], to: some(0, 20), mode: pick(['insert', 'overwrite']) }], ['slip_clip', { clipId: clip.id, by: some(-1.5, 1.5) }], ['roll_edit', { clipId: clip.id, by: some(-1.5, 1.5) }],
          ['set_speed', { clipId: clip.id, speed: pick([0.75, 1.25, 1.5]), ripple }], ['set_pace', { by: pick([0.9, 1.1, 1.25]) }], ['delete_ranges', { ranges: [{ start: some(0, 12), end: some(12, 14) }] }],
          ...(e.track('main').clips.length > 2 ? [['delete_clips', { clipIds: [clip.id], ripple }] as [string, unknown]] : []),
        ]);
        try {
          e.run(name, input);
          done++;
        } catch (error) {
          if (!(error instanceof CommandError) || error.message.includes('damaged')) throw error;
          continue;
        }
        const label = `seed ${seed}, step ${step}: ${name} ${JSON.stringify(input)}`;
        expect(checkSequence(e.seq, e.project), label).toEqual([]);
        // A word can be cut in two more than once.
        expect(wrong(e).length, `${label}: ${wrong(e).join(', ')}`).toBeLessThanOrEqual(1);
      }
    }
    expect(done).toBeGreaterThan(250);
  });

  it('go with a voice over pictures, and not with the pictures', () => {
    const e = new Editor({ transcripts });
    const shots = [0, 1, 2].map((i) => e.run('add_clip', { assetId: 'ast_still', at: i * 3, duration: 3, role: 'main' }).clipId);
    const voice = e.run('add_clip', { assetId: 'ast_voice', at: 0, role: 'voice' }).clipId;
    e.run('add_captions', { maxWords: 3 });
    const before = pages(e);
    e.run('trim_clip', { clipId: shots[0], endBy: -1, ripple: 'track' });
    expect(pages(e)).toEqual(before);
    e.run('move_clips', { clipIds: [voice], by: 1 });
    expect(pages(e)).toEqual(['v0 v1 v2 30-75', 'v3 v4 v5 75-120', 'v6 v7 v8 120-165', 'v9 v10 v11 165-210']);
    e.run('set_speed', { clipId: voice, speed: 1.25 });
    expect(wrong(e)).toEqual([]);
  });

  it('are cut in two where their words went apart, and are one again when these are back together', () => {
    const { e, ids } = speech();
    e.run('split_clip', { at: 7, clipIds: [ids[1]] });
    e.run('move_clips', { clipIds: [e.track('main').clips[2]!.id], by: 30 });
    expect(pages(e).slice(4, 7)).toEqual(['w12 w13 180-210', 'w24 w25 w26 360-405', 'w27 w28 w29 405-450']);
    expect(pages(e).at(-4)).toBe('w14 1110-1125');
  });

  it('come back with the words a trim had taken, on the page they were on', () => {
    const { e, ids } = speech();
    const before = pages(e);
    e.run('trim_clip', { clipId: ids[3], endBy: -1 });
    expect(pages(e).at(-1)).toBe('w45 675-690');
    e.run('trim_clip', { clipId: ids[3], endBy: 1 });
    expect(pages(e)).toEqual(before);
    // The same at its beginning.
    e.run('trim_clip', { clipId: ids[0], startBy: 1 });
    expect(pages(e)[0]).toBe('w2 30-45');
    e.run('trim_clip', { clipId: ids[0], startBy: -1 });
    expect(pages(e)).toEqual(before);
  });

  it('go while their shot runs backwards, and are there again when it is turned round once more', () => {
    const { e, ids } = speech();
    const before = pages(e);
    const second = before.slice(4, 8);
    e.run('set_speed', { clipId: ids[1], reversed: true });
    expect(pages(e)).toEqual(before.filter((page) => !second.includes(page)));
    expect(wrong(e)).toEqual([]);
    e.run('set_speed', { clipId: ids[1], reversed: false });
    expect(pages(e)).toEqual(before);
  });

  it('do not appear over a shot that speaks without them', () => {
    const { e, ids } = speech();
    e.run('delete_clips', { clipIds: captions(e).filter((c) => c.start >= 540).map((c) => c.id) });
    e.run('trim_clip', { clipId: ids[3], endBy: 2 });
    expect(captions(e).filter((c) => c.start >= 540)).toEqual([]);
  });

  it('leave no piece behind that says nothing, when a cut comes after the last word', () => {
    const { e } = speech();
    e.run('delete_ranges', { ranges: [{ start: 3.0, end: 4.42 }] });
    expect(pages(e).slice(0, 4)).toEqual(['w0 w1 w2 0-45', 'w3 w4 w5 45-90', 'w9 w10 w11 92-137', 'w12 w13 w14 137-182']);
    e.run('split_clip', { at: 1.45 });
    expect(captions(e).every((c) => c.caption!.words.length)).toBe(true);
  });

  it('that somebody wrote stay whole, with whoever speaks below them, and go with the shot they were over', () => {
    const e = new Editor();
    const ids = [0, 6, 12].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 6, mode: 'append' }).clipId);
    e.run('write_captions', { lines: [{ text: 'Das ist der erste Satz', start: 1, end: 5 }, { text: 'und das der zweite', start: 7, end: 11 }, { text: 'Schluss', start: 14, end: 16 }] });
    e.run('trim_clip', { clipId: ids[1], startBy: 2, ripple: 'all' });
    expect(pages(e)).toEqual(['Das ist der erste Satz 30-150', 'und das der zweite 180-270', 'Schluss 360-420']);
    // In less time, every word still has its turn.
    expect(captions(e)[1]!.caption!.words.at(-1)!.end).toBeCloseTo(3, 5);
    e.run('delete_clips', { clipIds: [ids[1]], ripple: 'all' });
    expect(pages(e)).toEqual(['Das ist der erste Satz 30-150', 'Schluss 240-300']);
    expect(e.lastNotes.join()).toContain('"und das der zweite"');
  });

  it('stay where they are on a locked track, and when nothing about their voice changes', () => {
    const { e, ids } = speech();
    const before = pages(e);
    const { clips } = e.track('captions');
    e.run('set_audio', { clipIds: [ids[1]], volume: -6 });
    e.run('add_text', { text: 'Hello', at: 2, duration: 2 });
    e.run('set_clip', { clipIds: [ids[0]], scale: 1.2 });
    expect(e.track('captions').clips).toBe(clips);
    e.run('set_track', { trackId: e.track('captions').id, locked: true });
    e.run('move_clips', { clipIds: [ids[3]], by: 2 });
    expect(pages(e)).toEqual(before);
  });

  it('are where somebody put them until their voice changes, and then keep that distance', () => {
    const { e, ids } = speech();
    const last = captions(e).at(-1)!.id;
    e.run('move_clips', { clipIds: [last], by: 0.2 });
    expect(e.clip(last).start).toBe(681);
    e.run('trim_clip', { clipId: ids[0], endBy: -1, ripple: 'all' });
    expect(e.clip(last).start).toBe(651);
  });

  it('are not touched when their shot is put into a sequence of its own', () => {
    const { e, ids } = speech();
    e.run('nest_clips', { clipIds: [ids[1]] });
    expect(captions(e)).toHaveLength(16);
  });

  it('do not have to be thought through again for an edit that has nothing to do with them, also in an hour of talk', () => {
    const words = Array.from({ length: 7200 }, (_, i) => ({ text: `w${i}`, start: i * 0.5, end: i * 0.5 + 0.4 }));
    const e = new Editor({ transcripts: { ast_long: { assetId: 'ast_long', language: 'en', provider: 'test', words } } });
    e.project = { ...e.project, assets: { ...e.project.assets, ast_long: { ...e.project.assets.ast_wide!, id: 'ast_long', duration: 3600 } } };
    const ids = Array.from({ length: 200 }, (_, i) => e.run('add_clip', { assetId: 'ast_long', from: i * 18, to: i * 18 + 18, mode: 'append' }).clipId);
    e.run('add_captions', { maxWords: 3 });
    const { clips } = e.track('captions');
    const from = Date.now();
    e.run('set_clip', { clipIds: [ids[5]], scale: 1.1 });
    e.run('trim_clip', { clipId: ids[1], endBy: -1, ripple: 'all' });
    expect(Date.now() - from).toBeLessThan(2500);
    expect(clips.length).toBeGreaterThan(2000);
    expect(captions(e)[1000]!.start).toBe(clips.find((c) => c.id === captions(e)[1000]!.id)!.start - 30);
  });
});

describe('a shot that goes into another video', () => {
  /** The second of four parts, cut out with the captions that belong to it alone. */
  function second() {
    const { e, ids } = speech(true);
    const before = e.seq;
    e.run('set_caption_style', { preset: 'slab' });
    const styled = e.seq;
    e.run('delete_clips', { clipIds: [ids[1]] });
    const left = new Set(e.seq.tracks.flatMap((t) => t.clips.map((c) => c.id)));
    e.run('create_sequence', { name: 'Other', aspect: '1:1' });
    return { e, from: { ...styled, markers: [], tracks: before.tracks.map((t, i) => ({ ...styled.tracks[i]!, clips: t.clips.filter((c) => !left.has(c.id)) })) } };
  }

  it('brings its captions and their look where there are none', () => {
    const { e, from } = second();
    e.run('paste_clips', { from, at: 0 });
    expect(e.seq.tracks.find((t) => t.role === 'captions')!.captionStyle!.preset).toBe('slab');
    expect(wrong(e)).toEqual([]);
  });

  it('has captions like the others where there are some', () => {
    const { e, from } = second();
    e.run('add_clip', { assetId: 'ast_wide', from: 40, to: 44, mode: 'append' });
    e.run('add_captions', { preset: 'clean', maxWords: 2 });
    e.run('paste_clips', { from, at: 4 });
    expect(e.seq.tracks.filter((t) => t.role === 'captions')).toHaveLength(1);
    expect(e.seq.tracks.find((t) => t.role === 'captions')!.captionStyle!.preset).toBe('clean');
    expect(wrong(e)).toEqual([]);
  });
});

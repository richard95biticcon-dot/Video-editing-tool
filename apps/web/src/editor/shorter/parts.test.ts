import { makeAsset, makeClip, makeProject, sequenceDuration, type Project, type Transcripts, type TranscriptWord } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { choose, fit, inTime, kept, lengthOf, partsOf, ROOM, type Part } from './parts';

const LINES = ['Most people cut their videos the slow way.', 'I did that for years.', 'Then one tool saved me 4 hours a week.', 'And it does the boring part for you.', 'My editor asked what changed.', 'Try it today with the link below.'];

/** Six lines of two seconds each with half a second between them, then three seconds with only an end card. */
function film(): { project: Project; transcripts: Transcripts; length: number } {
  const project = makeProject('Film', 'edit');
  project.assets['ast_a'] = makeAsset({ id: 'ast_a', kind: 'video', name: 'talk.mp4', duration: 60, width: 1080, height: 1920, fps: 30, hasAudio: true, hasTranscript: true });
  const seq = project.sequences[project.activeSequenceId]!;
  const main = seq.tracks.find((t) => t.role === 'main')!;
  const titles = seq.tracks.find((t) => t.role === 'overlay')!;
  main.clips.push(makeClip('video', { id: 'clp_a', assetId: 'ast_a', name: 'talk', start: 0, duration: 15 * 30 }), makeClip('solid', { id: 'clp_b', name: 'End card', start: 15 * 30, duration: 3 * 30 }));
  titles.clips.push(makeClip('text', { id: 'clp_t', name: 'Title', start: 15 * 30, duration: 3 * 30, text: { text: 'Free *shipping*\nthis week', width: 0.8, style: {} as never } }));
  const words = LINES.flatMap((line, i): TranscriptWord[] => {
    const list = line.split(' ');
    return list.map((text, k) => ({ text, start: i * 2.5 + (k * 2) / list.length, end: i * 2.5 + ((k + 1) * 2) / list.length }));
  });
  return { project, transcripts: { ast_a: { assetId: 'ast_a', language: 'en', words, createdAt: 0 } as never }, length: sequenceDuration(seq) / 30 };
}

const { project, transcripts, length } = film();
const seq = project.sequences[project.activeSequenceId]!;
const parts = partsOf(project, seq, transcripts);
const texts = (keep: Set<string>) => parts.filter((p) => keep.has(p.id)).map((p) => p.text);

describe('taking a video apart', () => {
  it('finds every line, and the stretch where nobody speaks with the title that is on screen', () => {
    expect(parts.map((p) => p.text)).toEqual([...LINES, 'Free shipping this week']);
    expect(parts.at(-1)).toMatchObject({ said: false, end: 18 });
  });

  it('splits a film without words where the shots change', () => {
    const silent = partsOf(project, seq, {});
    expect(silent.map((p) => [p.text, p.start, p.end])).toEqual([['talk', 0, 15], ['Free shipping this week', 15, 18]]);
  });

  it('knows which part of an ad a line belongs to', () => {
    const copy = structuredClone(project);
    copy.sequences[copy.activeSequenceId]!.tracks.find((t) => t.role === 'main')!.clips[0]!.beat = 'proof';
    expect(partsOf(copy, copy.sequences[copy.activeSequenceId]!, transcripts)[0]!.role).toBe('proof');
  });
});

describe('what stays', () => {
  const ids = (...n: number[]) => new Set(n.map((i) => parts[i]!.id));

  it('keeps everything when everything is kept', () => {
    expect(kept(parts, new Set(parts.map((p) => p.id)), length)).toEqual([{ start: 0, end: length }]);
  });

  it('leaves the pause between two neighbours alone, and a breath at a cut', () => {
    const [run, last] = kept(parts, ids(0, 1, 4), length);
    expect(run!.start).toBe(0);
    expect(run!.end).toBeCloseTo(4.5 + 0.25);
    expect(last!.start).toBeCloseTo(10 - 0.12);
    expect(last!.end).toBeCloseTo(12 + 0.25);
  });

  it('never cuts into the line next door', () => {
    const close: Part[] = [{ id: 'a', start: 0, end: 2, text: 'One.', said: true }, { id: 'b', start: 2.1, end: 4, text: 'Two.', said: true }];
    expect(kept(close, new Set(['b']), 4)).toEqual([{ start: 2.05, end: 4 }]);
    expect(kept(close, new Set(['a']), 4)[0]!.end).toBeCloseTo(2.05);
  });
});

describe('choosing', () => {
  it.each([15, 10, 6])('fits %i seconds, opens with the first line and ends on the offer', (target) => {
    const keep = choose(parts, target, length);
    expect(lengthOf(kept(parts, keep, length))).toBeLessThanOrEqual(target + ROOM);
    expect(texts(keep)[0]).toBe(LINES[0]);
    expect(texts(keep).at(-1)).toBe('Free shipping this week');
  });

  it('prefers the line with a number over small talk', () => {
    expect(texts(choose(parts, 10, length))).toContain(LINES[2]);
  });

  it('keeps one line when even that is longer than asked for', () => {
    expect(choose(parts, 1, length).size).toBe(1);
  });

  it('fills the length of a reel in which nobody speaks, with different shots from all over it', () => {
    // Three long shots, twenty short ones and an end card, of six files.
    const lengths = [4, 4, 4, ...Array.from({ length: 20 }, () => 1), 3];
    const reel = lengths.map((long, i): Part => {
      const start = lengths.slice(0, i).reduce((a, b) => a + b, 0);
      return { id: `s${i}`, start, end: start + long, text: `IMG_${i}.MOV`, said: false, shot: { assetId: `f${i % 6}`, at: 0 } };
    });
    const all = 35;
    const keep = choose(reel, 15, all);
    const seconds = lengthOf(kept(reel, keep, all));
    expect(seconds).toBeGreaterThan(14);
    expect(seconds).toBeLessThanOrEqual(15 + ROOM);
    expect(keep.has('s0') && keep.has('s23')).toBe(true);
    const chosen = reel.filter((p) => keep.has(p.id));
    expect(new Set(chosen.map((p) => p.shot!.assetId)).size).toBe(6);
    // Not only from its beginning.
    expect(chosen.filter((p) => p.start > 20 && p.end < 32).length).toBeGreaterThanOrEqual(3);
  });

  it('knows a video whose shots change on the beat', () => {
    const cutAt = (...frames: number[]) => {
      const reel = structuredClone(project);
      reel.assets['ast_song'] = makeAsset({ id: 'ast_song', kind: 'audio', name: 'song.mp3', role: 'music', duration: 20, beats: Array.from({ length: 40 }, (_, i) => i / 2), bpm: 120 });
      const { tracks } = reel.sequences[reel.activeSequenceId]!;
      tracks.find((t) => t.role === 'main')!.clips = frames.slice(1).map((end, i) => makeClip('video', { id: `clp_${i}`, assetId: 'ast_a', name: 'shot', start: frames[i]!, duration: end - frames[i]! }));
      tracks.find((t) => t.role === 'music')!.clips = [makeClip('audio', { id: 'clp_song', assetId: 'ast_song', name: 'song', start: 0, duration: 540 })];
      return inTime(reel, reel.sequences[reel.activeSequenceId]!);
    };
    expect(cutAt(0, 60, 91, 119, 150, 210)).toBe(true);
    expect(cutAt(0, 67, 98, 113, 150, 210)).toBe(false);
    // Two shots say nothing.
    expect(cutAt(0, 60, 120)).toBe(false);
    expect(inTime(project, seq)).toBe(false);
  });

  it('knows what is seen in a silent stretch', () => {
    const [talk, card] = partsOf(project, seq, {});
    expect(talk).toMatchObject({ shot: { assetId: 'ast_a', at: 7.5 } });
    expect(talk).not.toHaveProperty('titled');
    expect(card).toMatchObject({ titled: true });
    expect(card).not.toHaveProperty('shot');
  });

  it('brings a choice that is too long down to the length, in the order given', () => {
    const all = parts.map((p) => p.id);
    const keep = fit(parts, all, [all[1]!, all[4]!, all[3]!], 11, length);
    expect(texts(keep)).toEqual([LINES[0], LINES[2], LINES[5], 'Free shipping this week']);
    expect(fit(parts, [all[0]!, 'p99'], [], 15, length)).toEqual(new Set([all[0]]));
    expect(fit(parts, ['nonsense'], [], 10, length)).toEqual(choose(parts, 10, length));
  });
});

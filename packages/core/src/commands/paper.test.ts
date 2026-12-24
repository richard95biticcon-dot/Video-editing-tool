import { describe, expect, it } from 'vitest';
import { undo } from '../history';
import { exactFps } from '../time';
import { clipEnd, sequenceDuration, sourceSpan } from '../timeline';
import { timelineWords } from '../transcripts';
import type { PaperLine, Transcript, TranscriptWord } from '../types';
import { CommandError } from './index';
import { Editor } from './testing';

/** Lines a second apart, words of a quarter of a second. "[2.5]" is a pause of that length. */
function transcript(assetId: string, ...lines: string[]): Transcript {
  let at = 0.4;
  const words: TranscriptWord[] = [];
  for (const line of lines) {
    for (const part of line.split(' ')) {
      const pause = /^\[([\d.]+)\]$/.exec(part);
      if (pause) at += Number(pause[1]);
      else words.push({ text: part, start: at, end: (at += 0.3) - 0.05 });
    }
    at += 1;
  }
  return { assetId, language: 'en', provider: 'test', words };
}

const WIDE = ['Most people cut their', 'Most people cut their videos the slow way.', 'I did too for years.', 'Um so then [1.2] I tried it on my dog video.', 'Then the first draft took four minutes.', 'Then the first draft took me four minutes.', 'That is all there is to it.'];
const TALL = ['You drop the footage in here.', 'It finds the best line for you.'];

const editor = () => new Editor({ transcripts: { ast_wide: transcript('ast_wide', ...WIDE), ast_tall: transcript('ast_tall', ...TALL) } });
const said = (e: Editor) => timelineWords(e.project, e.seq, e.options.transcripts!).map((w) => w.text).join(' ');
const paper = (e: Editor): PaperLine[] => e.project.paper ?? [];
/** Word numbers of a line of a recording. */
const range = (lines: string[], index: number) => {
  const sizes = lines.map((l) => l.split(' ').filter((w) => !w.startsWith('[')).length);
  const from = sizes.slice(0, index).reduce((a, b) => a + b, 0);
  return { from, to: from + sizes[index]! - 1 };
};

describe('the cut on paper', () => {
  it('becomes a timeline in the order of the list, from several recordings, and is one step to undo', () => {
    const e = editor();
    e.run('set_paper_cut', { lines: [{ assetId: 'ast_tall', ...range(TALL, 1) }, { assetId: 'ast_wide', ...range(WIDE, 2) }, { assetId: 'ast_tall', ...range(TALL, 0) }] });
    const before = JSON.stringify(e.project.sequences);
    const built = e.run<{ seconds: number; clips: number }>('build_paper_cut', {});
    expect(said(e)).toBe(`${TALL[1]} ${WIDE[2]} ${TALL[0]}`);
    expect(built.clips).toBe(3);
    // An empty sequence is filled instead of leaving it behind.
    expect(Object.keys(e.project.sequences)).toHaveLength(1);
    expect(JSON.stringify(undo(e.project, e.history)!.project.sequences)).toBe(before);
    e.run('build_paper_cut', {});
    expect(Object.values(e.project.sequences).map((s) => s.name)).toEqual(['Paper cut', 'Paper cut 2']);
  });

  it('reorders and leaves out by id, and keeps the reason', () => {
    const e = editor();
    e.run('set_paper_cut', { lines: [0, 1].map((i) => ({ assetId: 'ast_tall', ...range(TALL, i) })) });
    const [a, b] = paper(e).map((l) => l.id);
    const result = e.run<{ used: number }>('set_paper_cut', { lines: [{ id: b }, { id: a, out: 'Too slow' }] });
    expect(result.used).toBe(1);
    expect(paper(e).map((l) => [l.id, l.out])).toEqual([[b, undefined], [a, 'Too slow']]);
    e.run('build_paper_cut', {});
    expect(said(e)).toBe(TALL[1]);
    e.run('set_paper_cut', { lines: [{ id: b }, { id: a, out: null }] });
    expect(paper(e)[1]!.out).toBeUndefined();
    // The same line with fewer words stays the same line.
    const { from } = range(TALL, 1);
    e.run('set_paper_cut', { lines: [{ id: b, from, to: from + 2 }, { id: a }] });
    expect(paper(e)[0]).toMatchObject({ id: b, assetId: 'ast_tall' });
    e.run('build_paper_cut', {});
    expect(said(e)).toBe(`It finds the ${TALL[0]}`);
    expect(() => e.run('set_paper_cut', { lines: [{ id: 'lin_nothere' }] })).toThrow(CommandError);
    expect(() => e.run('set_paper_cut', { lines: [{ assetId: 'ast_still', from: 0, to: 1 }] })).toThrow('no transcript');
  });

  it('takes a line twice, so that the best one can also open the video', () => {
    const e = editor();
    e.run('set_paper_cut', { lines: [0, 1].map((i) => ({ assetId: 'ast_tall', ...range(TALL, i) })) });
    const [a, b] = paper(e).map((l) => l.id);
    e.run('set_paper_cut', { lines: [{ id: b }, { id: a }, { id: b, over: 'ast_still' }] });
    expect(new Set(paper(e).map((l) => l.id)).size).toBe(3);
    expect(paper(e).map((l) => l.over)).toEqual([undefined, undefined, 'ast_still']);
    e.run('build_paper_cut', {});
    expect(said(e)).toBe(`${TALL[1]} ${TALL[0]} ${TALL[1]}`);
  });

  it('keeps neighbours in one clip, cuts long pauses, and never lets a dropped word be heard', () => {
    const e = editor();
    const at = (i: number) => ({ assetId: 'ast_wide', ...range(WIDE, i) });
    e.run('set_paper_cut', { lines: [at(1), at(2), at(3)] });
    e.run('build_paper_cut', { maxPause: 1.1, stumbles: false });
    // The pause of 1.2 s inside the last line is the only thing to cut.
    expect(e.track('main').clips).toHaveLength(2);
    e.run('build_paper_cut', { maxPause: null, stumbles: true });
    expect(said(e)).not.toContain('Um');
    const { words } = e.options.transcripts!.ast_wide!;
    const um = words.find((w) => w.text === 'Um')!;
    for (const clip of e.track('main').clips) {
      const end = clip.sourceIn + sourceSpan(clip, e.seq.fps);
      expect(end <= um.start + 0.02 || clip.sourceIn >= um.end - 0.02).toBe(true);
    }
  });

  it('shows the chosen footage over its line, and puts sound without a picture on the voice track', () => {
    const e = new Editor({ transcripts: { ast_voice: transcript('ast_voice', 'This is only a voice.', 'With a picture over it.') } });
    e.run('set_paper_cut', { lines: [{ assetId: 'ast_voice', from: 0, to: 4 }, { assetId: 'ast_voice', from: 5, to: 9, over: 'ast_still' }] });
    e.run('build_paper_cut', { footage: ['ast_tall'] });
    expect(e.track('voice').clips.length).toBeGreaterThan(0);
    const total = sequenceDuration(e.seq);
    const pictures = e.track('main').clips;
    expect(pictures.map((c) => c.assetId)).toContain('ast_still');
    // Nobody wants to look at black: the whole length is covered.
    let cursor = 0;
    for (const c of pictures) { expect(c.start).toBe(cursor); cursor = clipEnd(c); }
    expect(cursor).toBe(Math.round(total));
    expect(e.lastNotes).toEqual([]);
  });

  it('lets the chosen footage begin and end with the clip of its line, to the frame', () => {
    const e = editor();
    e.run('set_paper_cut', { lines: [{ assetId: 'ast_tall', ...range(TALL, 1) }, { assetId: 'ast_wide', ...range(WIDE, 2), over: 'ast_still' }, { assetId: 'ast_tall', ...range(TALL, 0) }] });
    e.run('build_paper_cut', {});
    const line = e.track('main').clips[1]!;
    expect(e.track('broll').clips.map((c) => [c.start, clipEnd(c)])).toEqual([[line.start, clipEnd(line)]]);
  });

  it('covers a voice without a picture in the middle of a cut first of all, or says how long the video is black', () => {
    const e = new Editor({ transcripts: { ast_wide: transcript('ast_wide', ...WIDE), ast_voice: transcript('ast_voice', 'This one [0.4] was only recorded with a microphone while we walked through the whole workshop and talked.') } });
    e.project = { ...e.project, assets: { ...e.project.assets, ast_dog: { ...e.project.assets.ast_tall!, id: 'ast_dog', name: 'dog_running.mp4', duration: 3, hasAudio: false } } };
    const lines = [{ assetId: 'ast_wide', ...range(WIDE, 1) }, { assetId: 'ast_voice', from: 0, to: 16 }, { assetId: 'ast_wide', ...range(WIDE, 3) }];
    e.run('set_paper_cut', { lines });
    e.run('build_paper_cut', {});
    const voice = e.track('voice').clips;
    expect(e.lastNotes.join()).toMatch(/^The video is black for \d\.\d seconds, because "[^"]+" has no picture\. Add other footage/);
    e.run('build_paper_cut', { footage: ['ast_dog'] });
    expect(e.lastNotes).toEqual([]);
    const seen = new Set([...e.track('main').clips, ...e.track('broll').clips].flatMap((c) => Array.from({ length: c.duration }, (_, i) => c.start + i)));
    expect(Array.from({ length: Math.round(sequenceDuration(e.seq)) }, (_, i) => i).filter((frame) => !seen.has(frame))).toEqual([]);
    // Not one that only flashes up, and none over the people who can be seen.
    const over = e.track('broll').clips;
    expect(over.length).toBeGreaterThan(1);
    expect(Math.min(...over.map((c) => c.duration))).toBeGreaterThanOrEqual(e.seq.fps);
    expect([over[0]!.start, clipEnd(over.at(-1)!)]).toEqual([voice[0]!.start, clipEnd(voice.at(-1)!)]);
  });
});

describe('the first cut', () => {
  it('keeps the last good takes in order, says what it left out, and lays footage over the talk', () => {
    const e = editor();
    e.project = { ...e.project, assets: { ...e.project.assets, ast_dog: { ...e.project.assets.ast_tall!, id: 'ast_dog', name: 'dog_running.mp4', hasAudio: false }, ast_x: { ...e.project.assets.ast_tall!, id: 'ast_x', name: 'IMG_1.mp4', hasAudio: false } } };
    const result = e.run<{ dropped: { text: string; why: string }[]; cutaways: number }>('first_cut', { assetIds: ['ast_wide', 'ast_tall', 'ast_dog', 'ast_x'] });
    expect(said(e)).toBe('Most people cut their videos the slow way. I did too for years. so then I tried it on my dog video. Then the first draft took me four minutes. That is all there is to it. You drop the footage in here. It finds the best line for you.');
    expect(result.dropped).toEqual([{ text: 'Most people cut their', why: 'False start' }, { text: 'Then the first draft took four minutes.', why: 'Said again later' }]);
    expect(paper(e).filter((l) => l.out)).toHaveLength(2);
    const over = e.track('broll').clips;
    expect(over.length).toBe(result.cutaways);
    const words = timelineWords(e.project, e.seq, e.options.transcripts!);
    const dog = over.find((c) => c.assetId === 'ast_dog')!;
    const heard = words.find((w) => w.text === 'dog')!.start * exactFps(e.seq.fps);
    expect(heard).toBeGreaterThanOrEqual(dog.start);
    expect(heard).toBeLessThan(clipEnd(dog));
    expect(dog.audio.muted).toBe(true);
    expect(over[0]!.start).toBeGreaterThan(2 * e.seq.fps);
  });

  it('takes a repaired version of a recording for the recording, not for a second take', () => {
    const plain = editor();
    const both = new Editor({ transcripts: { ...plain.options.transcripts, ast_clear: transcript('ast_clear', ...WIDE) } });
    const wide = both.project.assets.ast_wide!;
    both.project = { ...both.project, assets: { ...both.project.assets, ast_clear: { ...wide, id: 'ast_clear', name: 'Interview, less noise', ai: { provider: 'local', model: 'local/less-noise', capability: 'repair-video', sourceAssetIds: ['ast_wide'], params: { from: 0 } } } } };
    plain.run('first_cut', { assetIds: ['ast_wide'], build: false });
    both.run('first_cut', { assetIds: ['ast_clear', 'ast_wide'], build: false });
    expect(paper(both).map(({ id: _, ...line }) => line)).toEqual(paper(plain).map(({ id: _, ...line }) => line));
    // Chosen alone, it is a recording like any other.
    both.run('first_cut', { assetIds: ['ast_clear'], build: false });
    expect(new Set(paper(both).map((l) => l.assetId))).toEqual(new Set(['ast_clear']));
  });

  it('says which footage found no place', () => {
    const e = editor();
    e.run('first_cut', { assetIds: ['ast_tall', 'ast_still'] });
    expect(e.track('broll').clips).toHaveLength(0);
    expect(e.lastNotes.join()).toContain('left out, because the cut is too short');
    e.run('set_paper_cut', { lines: paper(e).map(({ id }, i) => ({ id, ...(i ? { over: 'ast_still' } : {}) })) });
    e.run('build_paper_cut', {});
    expect(e.track('broll').clips.map((c) => c.assetId)).toEqual(['ast_still']);
    expect(e.lastNotes).toEqual([]);
  });

  it('only fills the list when asked to', () => {
    const e = editor();
    e.run('first_cut', { assetIds: ['ast_wide'], build: false });
    expect(paper(e).length).toBeGreaterThan(5);
    expect(sequenceDuration(e.seq)).toBe(0);
  });

  it('explains what is missing', () => {
    expect(() => new Editor().run('first_cut', { assetIds: ['ast_wide'] })).toThrow('Nobody has read yet');
    expect(() => editor().run('first_cut', { assetIds: ['ast_still'] })).toThrow('Nobody speaks');
  });
});

describe('the shape of a cut on paper', () => {
  const frame = ({ seq }: Editor) => [seq.width, seq.height, seq.fps];
  const lines = (...of: [string, string[], number][]) => ({ lines: of.map(([assetId, all, i]) => ({ assetId, ...range(all, i) })) });
  const at25 = (e: Editor) => (e.project = { ...e.project, assets: { ...e.project.assets, ast_wide: { ...e.project.assets.ast_wide!, width: 1280, height: 720, fps: 25 } } });

  it('is that of the recording, also when an upright clip is open', () => {
    const e = editor();
    at25(e);
    e.run('add_clip', { assetId: 'ast_tall' });
    e.run('set_sequence', { placement: 'ig-reels' });
    e.run('set_paper_cut', lines(['ast_wide', WIDE, 1], ['ast_wide', WIDE, 2]));
    const built = e.run<{ width: number; height: number; fps: number }>('build_paper_cut', {});
    expect(frame(e)).toEqual([1920, 1080, 25]);
    expect(built).toMatchObject({ width: 1920, height: 1080, fps: 25 });
    expect(e.seq.placement).toBeUndefined();
    expect(e.track('main').clips.every((c) => c.fit === 'cover')).toBe(true);
  });

  it('is another one when somebody chooses it, and keeps the place it runs in when that takes it', () => {
    const e = editor();
    at25(e);
    e.run('add_clip', { assetId: 'ast_tall' });
    e.run('set_sequence', { placement: 'ig-reels' });
    e.run('set_paper_cut', lines(['ast_wide', WIDE, 1]));
    e.run('build_paper_cut', { aspect: '9:16' });
    expect(frame(e)).toEqual([1080, 1920, 25]);
    expect(e.seq.placement).toBe('ig-reels');
    e.run('build_paper_cut', { aspect: '1:1' });
    expect(frame(e)).toEqual([1080, 1080, 25]);
  });

  it('goes for an empty timeline that is filled as well, and is decided then', () => {
    const e = editor();
    at25(e);
    e.project = { ...e.project, sequences: { [e.seq.id]: { ...e.seq, asShot: true, placement: 'ig-reels' } } };
    expect(frame(e)).toEqual([1080, 1920, 30]);
    e.run('set_paper_cut', lines(['ast_wide', WIDE, 1], ['ast_tall', TALL, 0]));
    e.run('build_paper_cut', {});
    expect(Object.keys(e.project.sequences)).toHaveLength(1);
    expect(frame(e)).toEqual([1920, 1080, 25]);
    expect([e.seq.asShot, e.seq.placement]).toEqual([undefined, undefined]);
  });

  it('is that of the recording that is heard the most', () => {
    const e = editor();
    e.run('set_paper_cut', lines(['ast_wide', WIDE, 2], ['ast_tall', TALL, 0], ['ast_tall', TALL, 1]));
    e.run('build_paper_cut', {});
    expect(frame(e)).toEqual([1080, 1920, 30]);
    const [first, ...others] = paper(e).map((l) => l.id);
    e.run('set_paper_cut', { lines: [{ id: first }, ...others.map((id) => ({ id, out: 'Too slow' }))] });
    e.run('build_paper_cut', {});
    expect(frame(e)).toEqual([1920, 1080, 30]);
  });

  it('stays as it is for an ad and for a voice without a picture', () => {
    const ad = editor();
    ad.project = { ...ad.project, kind: 'ad' };
    ad.run('set_paper_cut', lines(['ast_wide', WIDE, 1]));
    ad.run('build_paper_cut', {});
    expect(frame(ad)).toEqual([1080, 1920, 30]);
    const voice = new Editor({ transcripts: { ast_voice: transcript('ast_voice', ...TALL) } });
    voice.run('set_sequence', { aspect: '4:5' });
    voice.run('first_cut', { assetIds: ['ast_voice', 'ast_still'] });
    expect(frame(voice)).toEqual([1080, 1350, 30]);
  });
});

describe('a first cut of a certain length', () => {
  const TALK = [
    'Welcome back to the show and thanks for listening again today.', 'We sell rolls and buns and also some cakes on a Saturday.', 'The van is parked behind the house next to the two bins.',
    'I had eleven pounds in the bank', 'I had eleven pounds in the bank and four people to pay.', 'I sat all of them down at six in the morning.', 'Nobody left, not one of them.',
    'The shop has a door and a small window at the side.', 'There is a tree in front of the van and also a bench.', 'The bench is made of wood and it stands in the sun.',
  ];
  const talk = (kind: 'clip' | 'ad' = 'clip') => {
    const e = new Editor({ transcripts: { ast_wide: transcript('ast_wide', ...TALK) } });
    e.project = { ...e.project, kind };
    return e;
  };
  type Cut = { lines: number; leftOut: number; noRoom?: number; seconds: number; dropped: { text: string; why: string }[] };

  it('keeps what says the most, and the rest stays on the list with the reason', () => {
    const e = talk();
    const before = e.project.paper;
    const cut = e.run<Cut>('first_cut', { assetIds: ['ast_wide'], seconds: 10, build: false });
    expect(cut.seconds).toBeLessThanOrEqual(10);
    expect(cut).toMatchObject({ lines: 3, leftOut: 7, noRoom: 6, dropped: [{ text: 'I had eleven pounds in the bank', why: 'False start' }] });
    expect(paper(e).map((l) => l.out ?? 'used')).toEqual(['A greeting or an advert', 'No room for it', 'No room for it', 'False start', 'used', 'used', 'used', 'No room for it', 'No room for it', 'No room for it']);
    expect(undo(e.project, e.history)!.project.paper).toEqual(before);
    e.run('build_paper_cut', {});
    expect(said(e)).toBe(TALK.slice(4, 7).join(' '));
    expect(sequenceDuration(e.seq) / 30).toBeCloseTo(cut.seconds, 0);
  });

  it('counts what is heard, without pauses and stumbles, and takes everything when there is room', () => {
    const e = talk();
    const all = e.run<Cut>('first_cut', { assetIds: ['ast_wide'], build: false });
    expect(all.noRoom).toBeUndefined();
    expect(e.run<Cut>('first_cut', { assetIds: ['ast_wide'], seconds: Math.ceil(all.seconds), build: false })).toMatchObject({ lines: all.lines, noRoom: 0, seconds: all.seconds });
    // With every pause kept, fewer lines fit into the same time.
    const [tight, loose] = [0.1, null].map((maxPause) => e.run<Cut>('first_cut', { assetIds: ['ast_wide'], seconds: 20, maxPause, build: false }));
    expect(tight!.lines).toBeGreaterThan(loose!.lines);
    expect(loose!.seconds).toBeLessThanOrEqual(20);
  });

  it('builds the timeline in the same step', () => {
    const e = talk();
    const cut = e.run<Cut & { width: number }>('first_cut', { assetIds: ['ast_wide'], seconds: 10 });
    expect(cut).toMatchObject({ lines: 3, width: 1920 });
    expect(sequenceDuration(e.seq) / 30).toBeLessThanOrEqual(10);
    expect(e.history.past).toHaveLength(1);
  });

  it('names a button for a person and a tool for the AI', () => {
    const hint = (actor: 'ai' | 'human') => { try { talk().run('build_paper_cut', {}, { actor }); } catch (error) { return (error as CommandError).hint; } };
    expect(hint('human')).toContain('"Suggest a first cut"');
    expect(hint('ai')).toContain('set_paper_cut');
  });
});

describe('repeats on the timeline', () => {
  it('go, and everything behind them closes up', () => {
    const e = editor();
    e.run('add_clip', { assetId: 'ast_wide', to: 25 });
    const { cut } = e.run<{ cut: { why: string }[]; removedSeconds: number }>('cut_repeats', {});
    expect(cut.map((c) => c.why)).toEqual(['False start', 'Said again later']);
    expect(said(e)).toBe('Most people cut their videos the slow way. I did too for years. Um so then I tried it on my dog video. Then the first draft took me four minutes. That is all there is to it.');
    // It begins with the take that stays, not with a flash of the one before.
    const { words } = e.options.transcripts!.ast_wide!;
    expect(e.track('main').clips[0]!.sourceIn).toBeCloseTo(words[4]!.start - 0.06, 1);
    e.run('cut_repeats', {});
    expect(e.lastNotes.join()).toContain('No line was said twice');
  });
});

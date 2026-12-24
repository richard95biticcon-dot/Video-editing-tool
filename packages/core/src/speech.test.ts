import { describe, expect, it } from 'vitest';
import { captionFixes, retimeWords, typedAnew, withBetween } from './captions';
import { makeAsset, makeClip, makeProject, makeSequence } from './defaults';
import { Editor } from './commands/testing';
import { scenesOf, speakers } from './floor';
import { reframe } from './reframe';
import { areaFor, areaOn, captionHeight, isWithin, keepSafe, runsAsAd, safeArea, type SafeArea } from './safe';
import { clipEnd } from './timeline';
import { audibleClips, correctedWords, lineFrom, respell, snapToSentences, timelineWords, withReaction, withSpelling, wordFinder } from './transcripts';
import type { ClipCandidate, FaceBox, TranscriptWord } from './types';

const words = (text: string, step = 0.4): TranscriptWord[] => text.split(' ').map((t, i) => ({ text: t, start: i * step, end: i * step + step * 0.8 }));
const said = (list: { text: string }[]) => list.map((w) => w.text).join(' ');

it('finds the words whose middle lies in a stretch, also where two people talk at once', () => {
  const spoken: TranscriptWord[] = Array.from({ length: 300 }, (_, i) => ({ text: String(i), start: i * 0.31 + (i % 7) * 0.4, end: i * 0.31 + (i % 7) * 0.4 + 0.1 + (i % 5) * 0.9 }));
  const find = wordFinder(spoken);
  for (const [start, end] of [[0, 1], [3.2, 9.7], [12, 12.4], [50, 200], [7, 7]] as const) {
    expect(find({ start, end })).toEqual(spoken.filter((w) => (w.start + w.end) / 2 >= start && (w.start + w.end) / 2 < end));
  }
});

describe('spelling and corrections', () => {
  it('writes a name heard as two words as one, keeping punctuation and time', () => {
    const out = respell(words('Meet "cut room," the editor'), [{ heard: 'cut room', write: 'Cutroom' }]);
    expect(said(out)).toBe('Meet "Cutroom," the editor');
    expect(out[1]).toMatchObject({ start: 0.4 });
    expect(out[1]!.end).toBeCloseTo(1.12);
  });

  it('leaves words that only contain the name alone', () => {
    expect(said(respell(words('a cutroomy cut and room'), [{ heard: 'cut room', write: 'Cutroom' }]))).toBe('a cutroomy cut and room');
  });

  it('writes a sign once that the correction brings along', () => {
    const rewrite = (text: string, heard: string, write: string) => said(respell(words(text), [{ heard, write }]));
    expect(rewrite('Now ($5 off) today, and 5 off tomorrow.', '$5 off', '$15 off')).toBe('Now ($15 off) today, and 15 off tomorrow.');
    expect(rewrite('It is 5 off, or $5 off.', '5 off', '$15 off')).toBe('It is $15 off, or $15 off.');
    expect(rewrite('At @halden and "Halden" today.', '@halden', '@haldn')).toBe('At @haldn and "haldn" today.');
    expect(rewrite('Buy the "Halden" today. Halden!', '"Halden"', '"Haldn"')).toBe('Buy the "Haldn" today. Haldn!');
    expect(rewrite('We love yahoo. Yahoo!', 'yahoo', 'Yahoo!')).toBe('We love Yahoo!. Yahoo!');
  });

  it('keeps the original word numbers when words are merged', () => {
    const project = makeProject('p', 'edit');
    project.fixes = { 'a:1': 'Cutroom', 'a:2': '' };
    expect(correctedWords(project, 'a', words('meet cut room now')).map((w) => [w.index, w.text])).toEqual([[0, 'meet'], [1, 'Cutroom'], [3, 'now']]);
  });

  it('leaves a place alone that somebody corrected by hand, whatever the rules say', () => {
    const project = makeProject('p', 'edit');
    project.brand.spellings = [{ heard: 'There', write: 'Halden' }];
    project.fixes = { 'a:0': 'There' };
    expect(said(correctedWords(project, 'a', words('There we go and there we are')))).toBe('There we go and Halden we are');
  });

  it('drops a rule that is taken back, and changes one that is written in another way', () => {
    const rules = [{ heard: 'There', write: 'two thirds' }, { heard: 'holden', write: 'Halden' }, { heard: 'cutroom', write: 'Cutroom' }];
    expect(withSpelling(rules, 'two thirds', 'there')).toEqual(rules.slice(1));
    expect(withSpelling(rules, 'Halden', 'Haldén')).toEqual([rules[0], { heard: 'holden', write: 'Haldén' }, rules[2], { heard: 'Halden', write: 'Haldén' }]);
    expect(withSpelling(rules, 'Cutroom', 'CutRoom')).toEqual([...rules.slice(0, 2), { heard: 'Cutroom', write: 'CutRoom' }]);
  });

  it('puts a passage that was typed anew where its words are said', () => {
    const typed = (text: string, next: string) => withBetween(typedAnew(words(text), next));
    expect(typed('for year and got to roles from the oven', 'for years I baked cinnamon rolls from the oven')).toEqual(['for', 'years', 'I', 'baked', 'cinnamon', 'rolls', 'from', 'the', 'oven']);
    expect(typed('we open at', 'we open every single night at')).toEqual(['we', 'open every single night', 'at']);
    expect(typed('open at', 'we open at')).toEqual(['we open', 'at']);
    expect(typed('a b', 'one two three four')).toEqual(['one two', 'three four']);
    expect([...typedAnew(words('open at night'), 'we open late at night only').between]).toEqual([[-1, 'we'], [0, 'late'], [2, 'only']]);
  });

  const caption = words('we love cut room today').map((w, i) => ({ ...w, ref: `a:${i}` }));
  it.each([
    ['we love Cutroom today', { 'a:2': 'Cutroom', 'a:3': '' }],
    ['we loved cut room today', { 'a:1': 'loved' }],
    ['we really love cut room today', { 'a:0': 'we really' }],
    ['we love cut room', { 'a:4': '' }],
    ['love a cut room now', { 'a:0': '', 'a:1': 'love a', 'a:4': 'now' }],
  ])('turns the edit "%s" into fixes that rebuild the same text', (text, fixes) => {
    expect(captionFixes(caption, text)).toEqual(fixes);
    const project = makeProject('p', 'edit');
    project.fixes = fixes;
    expect(said(correctedWords(project, 'a', words('we love cut room today')))).toBe(text);
  });

  it('does not move words that were not touched', () => {
    const out = retimeWords(caption, 'we love Cutroom today');
    expect(out.map((w) => w.text)).toEqual(['we', 'love', 'Cutroom', 'today']);
    expect(out[3]).toEqual(caption[4]);
    expect(out[2]!.start).toBeCloseTo(caption[2]!.start);
    expect(out[2]!.end).toBeCloseTo(caption[3]!.end);
  });

  it('keeps the words between two changes where they are', () => {
    const long = words('so I really think that this pan saves you time you know').map((w, i) => ({ ...w, ref: `a:${i}` }));
    const out = retimeWords(long, 'I think this pan saves time');
    expect(out).toEqual([1, 3, 5, 6, 7, 9].map((i) => long[i]));
    expect(retimeWords(long.slice(6, 8), 'Our pan saves money').map((w) => w.text)).toEqual(['Our', 'pan', 'saves', 'money']);
    expect(retimeWords(long.slice(6, 7), 'Our pan here')).toMatchObject([{ text: 'Our', start: long[6]!.start }, { text: 'pan' }, { text: 'here', end: expect.closeTo(long[6]!.end) }]);
  });
});

describe('clip edges', () => {
  it('moves rough times to where sentences start and end', () => {
    const spoken = words('First thought here. The best part starts now and it ends well. Then more talk.', 0.5);
    expect(snapToSentences(spoken, 2.2, 5.1)).toEqual({ start: 1.5, end: spoken[11]!.end });
  });
  it('leaves times alone when no sentence edge is near', () => {
    expect(snapToSentences(words('one two three.'), 40, 50)).toEqual({ start: 40, end: 50 });
  });
  it('ends after the laugh a sentence gets, and not after one that comes later', () => {
    const spoken = words('And he came back. No way.').map((w, i) => (i > 3 ? { ...w, start: w.start + 3, end: w.end + 3 } : w));
    const laugh = { start: 1.8, end: 2.8 };
    expect(snapToSentences(spoken, 0.1, 1.4, [laugh])).toEqual({ start: 0, end: 2.8 });
    expect(snapToSentences(spoken, 0.1, 1.4, [{ start: 3.4, end: 4 }]).end).toBeCloseTo(1.52);
    expect(withReaction(1.5, [{ start: 1.8, end: 9 }])).toBeCloseTo(4.8);
  });
  it('knows the line that is said from a place on, as it was corrected', () => {
    const spoken = { assetId: 'a', words: words('First thought here. The best part starts now.', 0.5) };
    const project = { ...makeProject('Test', 'edit'), fixes: { 'a:5': 'thing' } };
    expect(lineFrom(project, spoken, 1.5)).toBe('The best thing starts now.');
    expect(lineFrom(project, spoken, 2.1)).toBe('best thing starts now.');
    expect(lineFrom(project, spoken, 99)).toBe('');
  });
});

describe('safe areas', () => {
  const seq = makeSequence();
  it('takes the strictest margins when a video runs in several places', () => {
    const area = safeArea(seq, ['meta', 'tiktok'])!;
    expect(area.bottom).toBeCloseTo(672 / 1920);
    expect(area.right).toBeCloseTo(120 / 1080);
  });
  it('uses the chosen placement alone', () => {
    expect(safeArea({ ...seq, placement: 'meta-stories' }, ['meta'])!.bottom).toBeCloseTo(384 / 1920);
  });
  it('leaves more of a normal post visible than of an ad', () => {
    const [ad, post] = [false, true].map((posts) => safeArea(seq, ['instagram', 'tiktok', 'youtube'], posts)!) as [SafeArea, SafeArea];
    expect(post.bottom).toBeLessThan(ad.bottom - 0.1);
    expect(post.placements.map((p) => p.id)).toEqual(['ig-reels', 'tiktok-spark', 'yt-shorts']);
    // Upright, the apps of a platform that is only known for its ads cover a post as well.
    expect(safeArea(seq, ['meta'], true)).toEqual(safeArea(seq, ['meta']));
    expect(safeArea(seq, ['snapchat'], true)!.bottom).toBeCloseTo(330 / 1920);
    expect(safeArea({ ...seq, height: 1350 }, ['meta'], true)!.placements).toEqual([]);
    // Nothing lies over a wide video while it plays.
    expect(safeArea({ ...seq, width: 1920, height: 1080 }, ['youtube'], true)).toEqual({ top: 0.05, bottom: 0.05, left: 0.05, right: 0.05, placements: [] });
  });
  it('keeps clear of another platform as well, once a video goes there', () => {
    const [usual, also] = [['instagram', 'tiktok', 'youtube'], { ...seq, clearOf: ['meta'] }];
    const [before, after, meta] = [safeArea(seq, usual, true)!, safeArea(also, usual, true)!, areaOn(seq, 'meta', true)!];
    expect(meta).toEqual(safeArea(seq, ['meta']));
    expect(isWithin(before, meta)).toBe(false);
    expect(isWithin(after, meta) && isWithin(after, before)).toBe(true);
    expect(after.placements).toEqual([...before.placements, ...meta.placements]);
    // Also where one place was chosen, and where no app covers a post.
    expect(safeArea({ ...also, placement: 'meta-stories' }, usual)!.bottom).toBeCloseTo(384 / 1920);
    expect(safeArea({ ...also, placement: 'tiktok-spark' }, usual, true)!.bottom).toBeCloseTo(672 / 1920);
    expect(safeArea({ ...seq, clearOf: ['snapchat'], width: 1920, height: 1080 }, usual, true)!.top).toBe(0.05);
    // A place that was chosen on one platform says nothing about another.
    expect(areaOn({ ...seq, placement: 'tiktok-spark' }, 'meta', true)).toEqual(meta);
  });
  it('knows an ad from a post', () => {
    const [ads, clips] = [makeProject('Ads', 'ad'), makeProject('Clips', 'clip')];
    expect([runsAsAd(ads, seq), runsAsAd(clips, seq)]).toEqual([true, false]);
    // What somebody says counts, then what it was made from.
    expect([runsAsAd(ads, { ...seq, runsAs: 'post' }), runsAsAd(clips, { ...seq, runsAs: 'ad' })]).toEqual([false, true]);
    expect(runsAsAd(clips, { ...seq, variant: { scriptId: 's', aspect: '9:16', version: 1 } })).toBe(true);
    const cut = { ...ads, clip: { ...ads.clip, candidates: [{ sequenceId: seq.id } as ClipCandidate] } };
    expect([runsAsAd(cut, seq), runsAsAd(cut, { ...seq, id: 'seq_copy', madeFrom: seq.id }), runsAsAd(cut, { ...seq, id: 'seq_other' })]).toEqual([false, false, true]);
  });
  it('moves things only as far as needed', () => {
    const area = safeArea(seq, ['meta'])!;
    expect(keepSafe(0, 0.1, area)).toBe(0);
    expect(keepSafe(0.4, 0.1, area)).toBeCloseTo(0.5 - 0.35 - 0.05);
  });
});

describe('following the speaker', () => {
  const left = (talk: number): FaceBox => ({ x: 0.25, y: 0.4, w: 0.1, h: 0.16, talk });
  const right = (talk: number): FaceBox => ({ x: 0.75, y: 0.4, w: 0.12, h: 0.18, talk });
  const samples = Array.from({ length: 40 }, (_, i) => (i < 20 ? [left(0.6), right(0.02)] : [left(0.03), right(0.7)]));

  it('finds who has the floor', () => {
    const who = speakers(samples.map((boxes) => ({ boxes, cut: false })), 0.25);
    expect(who[3]).toBe(0);
    expect(who[30]).toBe(1);
  });

  it('cuts from one person to the other instead of panning', () => {
    const asset = makeAsset({ kind: 'video', name: 'pod', width: 1920, height: 1080, duration: 10, faces: { interval: 0.25, samples } });
    const seq = makeSequence({ fps: 30 });
    const clip = makeClip('video', { id: 'c', start: 0, duration: 300, assetId: asset.id });
    const keys = reframe(clip, asset, seq, scenesOf([clip], asset, 30)).x;
    expect(keys[0]!.v).toBeGreaterThan(0.5);
    const jump = keys.findIndex((k) => k.ease === 'hold');
    expect(jump).toBeGreaterThanOrEqual(0);
    expect(keys[jump + 1]!.t - keys[jump]!.t).toBe(1);
    expect(keys[jump + 1]!.v).toBeLessThan(-0.5);
    expect(keys[jump + 1]!.t).toBeGreaterThan(120);
    expect(keys[jump + 1]!.t).toBeLessThan(165);
  });

  it('stays with one person when nobody can be heard to speak', () => {
    const still = samples.map((boxes) => boxes.map(({ talk: _, ...b }) => b));
    const asset = makeAsset({ kind: 'video', name: 'pod', width: 1920, height: 1080, duration: 10, faces: { interval: 0.25, samples: still } });
    const clip = makeClip('video', { id: 'c', start: 0, duration: 300, assetId: asset.id });
    expect(reframe(clip, asset, makeSequence({ fps: 30 }), scenesOf([clip], asset, 30)).x).toHaveLength(1);
  });
});

describe('captions', () => {
  it('stay clear of the app buttons and keep corrections when made again', () => {
    const e = new Editor({ transcripts: { ast_voice: { assetId: 'ast_voice', language: 'en', provider: 'test', words: words('corected words stay fixed when captions are made again') } } });
    e.run('add_clip', { assetId: 'ast_voice', at: 0 });
    e.run('add_captions', { preset: 'punch' });
    const track = () => e.seq.tracks.find((t) => t.role === 'captions')!;
    const area = areaFor(e.project, e.seq);
    expect(track().captionStyle!.y).toBeLessThanOrEqual(0.5 - area!.bottom - captionHeight(track().captionStyle!, e.seq) / 2 + 0.001);
    const [first] = track().clips;
    const before = first!.caption!.words.map((w) => w.text);
    e.run('edit_caption', { clipId: first!.id, text: ['Corrected', ...before.slice(1)].join(' ') });
    e.run('add_captions', { maxWords: 2 });
    expect(track().clips[0]!.caption!.words[0]!.text).toBe('Corrected');
  });

  it('end with the picture, not a moment after it', () => {
    const e = new Editor({ transcripts: { ast_wide: { assetId: 'ast_wide', language: 'en', provider: 'test', words: words('the last word sits right on the cut') } } });
    // The last word ends at 3.12 s, and so does the clip.
    e.run('add_clip', { assetId: 'ast_wide', from: 0, to: 3.12, at: 0 });
    e.run('add_captions', { preset: 'clean' });
    const captions = e.seq.tracks.find((t) => t.role === 'captions')!;
    expect(clipEnd(captions.clips.at(-1)!)).toBe(clipEnd(e.track('main').clips.at(-1)!));
  });
});

describe('two recordings of one talk', () => {
  /** A camera whose sound is on, and a recorder of its own under it. They heard the same people, a little apart, or two microphones heard one person each. */
  const heard = (recorder: string, camera: string, late = 0.12) => {
    const shifted = words(camera).map((w) => ({ ...w, start: w.start + late, end: w.end + late }));
    const transcripts = { rec: { assetId: 'rec', language: 'en', provider: 'x', words: words(recorder) }, cam: { assetId: 'cam', language: 'en', provider: 'x', words: shifted } };
    const e = new Editor({ transcripts });
    const file = { duration: 20, hasAudio: true, hasTranscript: true, status: 'ready' as const };
    e.project = { ...e.project, assets: { ...e.project.assets, rec: makeAsset({ ...file, id: 'rec', kind: 'audio', name: 'r.wav' }), cam: makeAsset({ ...file, id: 'cam', kind: 'video', name: 'c.mp4', width: 1920, height: 1080, fps: 30 }) } };
    e.run('add_clip', { assetId: 'cam', at: 0, from: 0, to: 12 });
    e.run('add_clip', { assetId: 'rec', role: 'voice', at: 0, from: 0, to: 12 });
    return timelineWords(e.project, e.seq, transcripts);
  };

  it('say every word once, as the recorder has it, and what only the camera caught as well', () => {
    const once = heard('we open at five Nobody sleeps much', 'we open at nine nobody sleeps much here');
    expect(said(once)).toBe('we open at five Nobody sleeps much here');
    expect(once.map((w) => w.assetId)).toEqual([...Array(7).fill('rec'), 'cam']);
  });

  it('keep every word of two people who talk at once', () => {
    expect(heard('I never said that to him', 'well you did you know')).toHaveLength(11);
    expect(heard('hello there', 'hello there')).toHaveLength(4);
  });
});

describe('what can be heard', () => {
  it('follows mute and solo the way the sound does', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide' });
    e.run('add_clip', { assetId: 'ast_voice' });
    e.run('add_clip', { assetId: 'ast_music' });
    const heard = () => audibleClips(e.project, e.seq).map((c) => c.track.role);
    const solo = (role: string, on: boolean) => e.run('set_track', { trackId: e.track(role).id, solo: on });
    expect(heard()).toEqual(['main', 'voice']);
    // A soloed sound track is heard alone, so words spoken in the picture must not become captions.
    solo('voice', true);
    expect(heard()).toEqual(['voice']);
    solo('voice', false);
    // Soloing one picture only turns off the other pictures.
    solo('broll', true);
    expect(heard()).toEqual(['voice']);
    solo('broll', false);
    e.run('set_track', { trackId: e.track('main').id, muted: true });
    expect(heard()).toEqual(['voice']);
  });
});

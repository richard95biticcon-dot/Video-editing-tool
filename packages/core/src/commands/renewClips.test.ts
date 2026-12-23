import { describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { headlineOf } from '../headlines';
import { undo } from '../history';
import { sequenceDuration } from '../timeline';
import type { Clip, Sequence } from '../types';
import { finishedClips } from './clipLook';
import { endingsOf, wornHeadline } from './headline';
import { lossesOf, momentOf, movedSince } from './renewClips';
import { Editor } from './testing';

const words = Array.from({ length: 140 }, (_, i) => ({ text: i % 10 === 9 ? 'end.' : `w${i}`, start: i * 0.4, end: i * 0.4 + 0.35 }));

/** One clip of twelve seconds, with captions and a headline. */
function made(recipe: object = {}) {
  const e = new Editor({ transcripts: { ast_talk: { assetId: 'ast_talk', language: 'en', provider: 'test', words } } });
  const samples = Array.from({ length: 121 }, () => [{ x: 0.5, y: 0.5, w: 0.14, h: 0.26, talk: 0.5 }]);
  e.project = { ...e.project, assets: { ...e.project.assets, ast_talk: makeAsset({ id: 'ast_talk', kind: 'video', name: 'Talk', duration: 60, width: 1920, height: 1080, fps: 30, hasAudio: true, faces: { interval: 0.5, samples } } as never) } };
  e.run('set_clip_settings', { recipe: { removeSilences: false, removeFillers: false, punchIns: false, ...recipe } });
  const moment = e.run<{ candidates: { id: string }[] }>('add_candidates', { assetId: 'ast_talk', candidates: [{ start: 4, end: 16, title: 'Six things', headline: 'One thing', score: 80 }] }).candidates[0]!.id;
  const id = e.run<{ sequences: { sequenceId: string }[] }>('build_clips', { candidateIds: [moment] }).sequences[0]!.sequenceId;
  const seq = (): Sequence => e.project.sequences[id]!;
  const on = (role: string): Clip[] => seq().tracks.find((t) => t.role === role)!.clips;
  const candidate = () => e.project.clip.candidates[0]!;
  const renew = (more: object = {}) => e.run<{ renewed: { sequenceId: string; seconds: number }[]; left: { reason: string; lost?: string[] }[] }>('renew_clips', { sequenceIds: [id], ...more });
  return { e, id, moment, seq, on, candidate, renew, work: () => seq().built!.clip!.work, lost: () => lossesOf(e.project, seq(), candidate()), says: () => headlineOf(seq())!.text!.text };
}
const seconds = (seq: Sequence) => sequenceDuration(seq) / 30;

describe('a clip nobody has worked on', () => {
  it('is made again in its place, with its name, its texts and the words at its end', () => {
    const { e, id, moment, seq, renew, candidate } = made();
    e.run('set_sequence', { sequenceId: id, name: 'Mine', posts: { tiktok: { title: '', text: 'Read this' } } });
    e.run('set_ending', { text: 'part two is up' });
    e.run('set_candidate', { candidateId: moment, end: 20 });
    e.run('set_clip_settings', { recipe: { headlineLook: { look: 'loud' } } });
    const { renewed, left } = renew();
    expect([renewed.map((r) => r.sequenceId), left]).toEqual([[id], []]);
    expect(seq()).toMatchObject({ id, name: 'Mine', posts: { tiktok: { text: 'Read this' } } });
    expect(seconds(seq())).toBeCloseTo(16.24, 1);
    expect(endingsOf(seq()).map((c) => c.text!.text)).toEqual(['part two is up']);
    expect(wornHeadline(e.project, seq(), headlineOf(seq())!)).toEqual({ look: 'loud' });
    expect(candidate().sequenceId).toBe(id);
    expect(Object.values(e.project.sequences).filter((s) => s.name.startsWith('Mine') || s.name.startsWith('Six'))).toHaveLength(1);
  });

  it('says whether its moment was moved since', () => {
    const { e, moment, renew, candidate } = made();
    const moved = () => movedSince(e.project, candidate());
    expect(moved()).toBe(false);
    e.run('set_candidate', { candidateId: moment, title: 'Another name', headline: 'Another line' });
    expect(moved()).toBe(false);
    e.run('set_candidate', { candidateId: moment, opening: { start: 10, end: 12 } });
    expect(moved()).toBe(true);
    renew();
    expect(moved()).toBe(false);
  });

  it.each([{}, { punchIns: true, smoothJumps: true, progressBar: true, pace: 1.1, musicAssetId: 'ast_music' }, { layout: 'split', both: true }])('counts nothing as work that the app does everywhere, nor a clip that was only split: %j', (recipe) => {
    const { e, id, moment, work, lost } = made(recipe);
    e.run('split_clip', { at: 5 });
    e.run('fix_words', { words: [{ assetId: 'ast_talk', index: 12, text: 'Right' }] });
    e.run('set_candidate', { candidateId: moment, headline: 'Another line' });
    e.run('set_clip_settings', { recipe: { headlineLook: { look: 'loud' } } });
    e.run('hand_on_look', {});
    e.run('set_sequence', { sequenceId: id, name: 'Mine' });
    e.run('set_track', { trackId: e.track('main').id, height: 90 });
    expect(work()).toEqual([]);
    expect(lost()).toEqual({ known: true, lost: [] });
  });
});

describe('work on a clip', () => {
  it('is noted by its kind, once, and is gone again when it is undone', () => {
    const { e, on, work } = made();
    const main = () => on('main')[0]!.id;
    const does = (name: string, input: object) => {
      e.run(name, input);
      const found = work();
      const back = undo(e.project, e.history)!;
      expect(back.project.sequences[e.project.activeSequenceId]!.built!.clip!.work, `${name} undone`).toEqual([]);
      e.project = back.project;
      e.history = back.history;
      return found;
    };
    expect(does('delete_ranges', { ranges: [{ start: 3, end: 5 }] })).toEqual(['cuts']);
    expect(does('trim_clip', { clipId: main(), startBy: 1 })).toEqual(['cuts']);
    expect(does('set_speed', { clipId: main(), speed: 1.2 })).toEqual(['cuts']);
    expect(does('set_clip', { clipIds: [main()], scale: 1.3 })).toEqual(['framing']);
    expect(does('punch_ins', { splitSentences: true, strength: 1 })).toEqual(['framing']);
    expect(does('set_color', { clipIds: [main()], exposure: 0.4 })).toEqual(['colour']);
    expect(does('set_audio', { clipIds: [main()], volume: 0.5 })).toEqual(['sound']);
    expect(does('set_headline', { look: 'loud' })).toEqual(['headline']);
    expect(does('set_caption_style', { preset: 'clean' })).toEqual(['captions']);
    expect(does('edit_caption', { clipId: on('captions')[0]!.id, emphasize: [0] })).toEqual(['words']);
    expect(does('delete_clips', { clipIds: [on('captions')[0]!.id], ripple: 'none' })).toEqual(['words']);
    // Another wording is a correction, which a new clip has as well.
    expect(does('edit_caption', { clipId: on('captions')[0]!.id, text: 'Something else' })).toEqual([]);
    expect(does('add_marker', { at: 2, name: 'Here' })).toEqual([]);
    e.run('set_headline', { look: 'loud' });
    e.run('set_headline', { size: 50 });
    expect(work()).toEqual(['headline']);
  });

  it('is noted on the music that the app has laid, but not when that is handed on, nor where it ends', () => {
    const { e, on, work, lost } = made({ musicAssetId: 'ast_music' });
    e.run('set_ending', { text: 'part two is up' });
    expect(work()).toEqual([]);
    e.run('set_clip_settings', { recipe: { musicAssetId: 'ast_voice' } });
    e.run('hand_on_look', { captions: false, headline: false, music: true });
    expect([on('music')[0]!.assetId, work()]).toEqual(['ast_voice', []]);
    e.run('set_audio', { clipIds: [on('music')[0]!.id], volume: -20 });
    expect(work()).toEqual(['music']);
    expect(lost()).toEqual({ known: true, lost: ['What was changed on its music'] });
  });

  it('is named before it is lost, and only lost when somebody says so', () => {
    const { e, on, seq, renew, says } = made();
    e.run('delete_ranges', { ranges: [{ start: 3, end: 5 }] });
    e.run('set_headline', { look: 'card' });
    e.run('set_text', { clipIds: [headlineOf(seq())!.id], text: 'Typed on the timeline' });
    e.run('add_clip', { assetId: 'ast_music', role: 'music', at: 0 });
    e.run('add_clip', { assetId: 'ast_still', role: 'broll', at: 2, duration: 2 });
    e.run('add_text', { text: 'Tom Okafor', preset: 'lower-third', at: 1, duration: 3 });
    e.run('add_marker', { at: 2, name: 'Here' });
    const before = e.project;
    const { renewed, left } = renew();
    expect(renewed).toEqual([]);
    expect(left[0]!.reason).toContain('Somebody has worked on it');
    expect(left[0]!.lost).toEqual(['Cuts that were made on its timeline', 'The look of its headline', '1 picture or video ("still.png")', '1 title ("Tom Okafor")', '1 piece of music ("music.mp3")', '1 marker']);
    expect(e.project.sequences).toEqual(before.sequences);

    expect(renew({ anyway: true }).renewed).toHaveLength(1);
    expect(seconds(seq())).toBeCloseTo(12.24, 1);
    // What the headline says is on the clip, so it counts more than what the moment said once.
    expect(says()).toBe('Typed on the timeline');
    expect([on('music'), on('broll'), seq().markers]).toEqual([[], [], []]);
    expect(undo(e.project, e.history)!.project.sequences).toEqual(before.sequences);
  });

  it('is only the look of captions and headline as long as new clips have another one', () => {
    const { e, lost } = made();
    e.run('set_headline', { look: 'loud' });
    e.run('set_caption_style', { preset: 'clean' });
    expect(lost().lost).toEqual(['The look of its headline', 'The look of its captions']);
    e.run('set_usual_captions', { where: ['clips'], preset: 'clean' });
    e.run('set_clip_settings', { recipe: { headlineLook: { look: 'loud' } } });
    expect(lost().lost).toEqual([]);
    e.run('set_speaker', { words: [{ assetId: 'ast_talk' }], name: 'Tom' });
    e.run('color_captions_by_speaker', {});
    expect(lost().lost).toEqual(['The look of its captions']);
    e.run('set_clip_settings', { recipe: { speakerColors: true } });
    expect(lost().lost).toEqual([]);
    e.run('delete_clips', { clipIds: e.track('captions').clips.map((c) => c.id), ripple: 'none' });
    expect(lost().lost).toEqual(['That its captions were taken off']);
  });

  it('cannot be told on a clip from before it was noted, so that is left alone as well', () => {
    const { e, id, renew } = made();
    const { built: _, ...old } = e.project.sequences[id]!;
    e.project = { ...e.project, sequences: { ...e.project.sequences, [id]: old } };
    expect(renew().left[0]!.reason).toContain('before the app noted');
    expect(renew({ anyway: true }).renewed).toHaveLength(1);
    expect(e.project.sequences[id]!.built!.clip!.work).toEqual([]);
  });

  it('counts the background and the wave of a recording that is only sound as made by the app', () => {
    const e = new Editor();
    const { candidates } = e.run<{ candidates: { id: string }[] }>('add_candidates', { assetId: 'ast_music', candidates: [{ start: 2, end: 12, title: 'Only sound', headline: 'Listen', score: 50 }] });
    const id = e.run<{ sequences: { sequenceId: string }[] }>('build_clips', { candidateIds: [candidates[0]!.id] }).sequences[0]!.sequenceId;
    const lost = () => lossesOf(e.project, e.project.sequences[id]!, momentOf(e.project, id)!).lost;
    expect(lost()).toEqual([]);
    e.run('add_clip', { assetId: 'ast_voice', role: 'sfx', at: 1 });
    expect(lost()).toEqual(['1 sound effect ("voice.mp3")']);
  });

  it('is left alone on a track that nobody may change', () => {
    const { e, renew } = made();
    e.run('set_track', { trackId: e.track('main').id, locked: true });
    expect(renew({ anyway: true }).left[0]!.reason).toContain('is locked');
  });
});

describe('another version of a clip', () => {
  it('goes beside the one there is, under a name of its own', () => {
    const { e, id, moment } = made();
    e.run('set_headline', { look: 'loud' });
    const two = e.run<{ sequences: { sequenceId: string; name: string }[] }>('build_clips', { candidateIds: [moment] }).sequences[0]!;
    expect(two.name).toBe('Six things 2');
    expect(e.project.sequences[id]).toMatchObject({ name: 'Six things', madeFrom: two.sequenceId });
    expect(finishedClips(e.project).map((s) => s.id).sort()).toEqual([id, two.sequenceId].sort());
    // Only the newest one is made from the moment again.
    expect([momentOf(e.project, id), momentOf(e.project, two.sequenceId)?.id]).toEqual([undefined, moment]);
    expect(e.run<{ left: { reason: string }[] }>('renew_clips', { sequenceIds: [id], anyway: true }).left[0]!.reason).toContain('newer clip');
  });

  it('gets the new headline of its moment too, until somebody writes another one on it', () => {
    const { e, id, moment } = made();
    const wide = e.run<{ sequenceId: string }>('duplicate_sequence', { sequenceId: id, aspect: '1:1', name: 'Square' }).sequenceId;
    const says = () => [id, wide].map((s) => headlineOf(e.project.sequences[s]!)!.text!.text);
    e.run('set_candidate', { candidateId: moment, headline: 'Another line' });
    expect(says()).toEqual(['Another line', 'Another line']);
    e.run('activate_sequence', { sequenceId: wide });
    e.run('set_headline', { text: 'Only here' });
    e.run('set_candidate', { candidateId: moment, headline: 'A third line' });
    expect(says()).toEqual(['A third line', 'Only here']);
    // And the other way round.
    e.run('activate_sequence', { sequenceId: id });
    e.run('set_headline', { text: 'Typed in the clip' });
    expect(e.project.clip.candidates[0]!.headline).toBe('Typed in the clip');
  });
});

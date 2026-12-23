import { beforeEach, describe, expect, it } from 'vitest';
import { isBleeped } from './bleep';
import { Editor } from './commands/testing';
import { makeAsset } from './defaults';
import { bleepedOnce } from './sameSound';
import { ranWith } from './together';
import { wordsOfPart } from './transcripts';
import type { Asset, Transcript } from './types';

const TEXT = 'Hello there damn it Cutrum is out now for everybody who edits at night and hates damn noise';
/** A word every half second, from the first one on. */
const words = TEXT.split(' ').map((text, i) => ({ text, start: i / 2 + 0.05, end: i / 2 + 0.45 }));
const talk = makeAsset({ id: 'talk', kind: 'video', name: 'Talk.mov', duration: 20, width: 1920, height: 1080, fps: 30, status: 'ready', hasAudio: true, hasTranscript: true });
const version = (id: string, of: string, from: number, duration: number, capability = 'repair-video'): Asset => makeAsset({ ...talk, id, name: id, duration, ai: { provider: 'local', model: 'x', capability, params: { from }, sourceAssetIds: [of] } });

let e: Editor;
beforeEach(() => {
  const transcript: Transcript = { assetId: 'talk', language: 'en', provider: 'x', words };
  e = new Editor({ transcripts: { talk: transcript, calm: { ...transcript, assetId: 'calm', words: wordsOfPart(words, 1, 7) } } });
  // "calm" begins with the third word, "smooth" with the fifth.
  for (const file of [talk, version('calm', 'talk', 1, 7), version('smooth', 'calm', 1, 4), version('other', 'talk', 0, 8, 'edit-video')]) e.project = { ...e.project, assets: { ...e.project.assets, [file.id]: file } };
});
const refs = () => e.track('captions').clips.flatMap((c) => c.caption!.words.map((w) => [w.text, w.ref]));

describe('another version of the same footage', () => {
  it('takes along which words are corrected, covered and by whom they are said', () => {
    const { clipId } = e.run('add_clip', { assetId: 'talk', at: 0, from: 2, to: 5 });
    e.run('fix_words', { words: [{ assetId: 'talk', index: 4, text: 'Cutroom' }] });
    e.run('bleep_words', { also: ['damn'] });
    e.run('set_speaker', { words: [{ assetId: 'talk', from: 0, to: 9 }], name: 'Ada' });
    e.run('add_captions', {});
    e.run('keep_take', { assetId: 'smooth', clipIds: [clipId] });
    expect(e.clip(clipId)).toMatchObject({ assetId: 'smooth', sourceIn: 0 });
    expect(e.project.fixes).toEqual({ 'talk:4': 'Cutroom', 'smooth:0': 'Cutroom' });
    // The second "damn" lies behind the end of the repaired part.
    expect(e.project.bleep!.words.filter((w) => w.assetId === 'smooth')).toEqual([]);
    expect(e.project.voices!.smooth).toEqual([{ ...e.project.voices!.talk![0]!, start: 0, end: expect.closeTo(3, 1) as number }]);
    expect(refs().slice(0, 2)).toEqual([['Cutroom', 'smooth:0'], ['is', 'smooth:1']]);
    expect(e.lastNotes).toEqual([]);
  });

  it('covers a word in the file it goes to, and back again in the one it came from', () => {
    const { clipId } = e.run('add_clip', { assetId: 'talk', at: 0, from: 1, to: 4 });
    e.run('bleep_words', { also: ['damn'] });
    e.run('keep_take', { assetId: 'calm', clipIds: [clipId] });
    expect(isBleeped(e.project.bleep!.words, 'calm', { start: 0.05, end: 0.45 })).toBe(true);
    expect(bleepedOnce(e.project).map((w) => w.text)).toEqual(['damn', 'damn']);
    e.run('fix_words', { words: [{ assetId: 'calm', index: 2, text: 'Cutroom' }] });
    e.run('keep_take', { assetId: 'talk', clipIds: [clipId] });
    expect(e.project.fixes['talk:4']).toBe('Cutroom');
  });

  it('knows them already when a version arrives, before any clip shows it', () => {
    e.run('add_clip', { assetId: 'talk', at: 0, from: 0, to: 10 });
    e.run('bleep_words', { also: ['damn'] });
    e.run('add_assets', { assets: [{ ...version('late', 'talk', 0, 0), status: 'processing' }] });
    e.run('patch_asset', { assetId: 'late', fields: { status: 'ready', duration: 20 } });
    expect(e.project.bleep!.words.filter((w) => w.assetId === 'late')).toHaveLength(2);
    expect(bleepedOnce(e.project)).toHaveLength(2);
  });

  it('leaves the captions alone when something else may be said, and says so', () => {
    const { clipId } = e.run('add_clip', { assetId: 'talk', at: 0, from: 1, to: 4 });
    e.run('add_captions', {});
    const before = refs();
    e.run('keep_take', { assetId: 'other', clipIds: [clipId] });
    expect(refs()).toEqual(before);
    expect(e.lastNotes.join()).toContain('still follow what is said in "Talk.mov"');
  });

  it('keeps its place among the cameras that ran at the same time', () => {
    const together = [{ id: 'event', recordings: [{ assetId: 'talk', at: 10, pace: 1 }, { assetId: 'ast_wide', at: 0, pace: 1.5 }] }];
    const project = { ...e.project, together };
    expect(ranWith(project, 'smooth')).toEqual([{ assetId: 'smooth', at: 12, pace: 1 }, { assetId: 'ast_wide', at: 0, pace: 1.5 }]);
    expect(ranWith(project, 'talk')).toEqual(together[0]!.recordings);
    expect(ranWith(project, 'ast_tall')).toEqual([]);
  });
});

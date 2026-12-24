import { beforeEach, describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { withTypedIn } from '../heardAgain';
import { undo } from '../history';
import type { Transcript, TranscriptWord } from '../types';
import { Editor } from './testing';

/** A word every 0.4 seconds, and a pause of three seconds after the fourth. */
const spoken = (text: string): TranscriptWord[] => text.split(' ').map((word, i) => {
  const start = i * 0.4 + (i > 3 ? 3 : 0);
  return { text: word, start, end: start + 0.35, speaker: 'Tom' };
});

let e: Editor;
let talk: Transcript;
/** What each caption says, and when it comes and goes, in seconds. */
const captions = () => e.track('captions').clips.map((c) => [c.caption!.words.map((w) => w.text).join(' '), Number((c.start / 30).toFixed(1)), Number(((c.start + c.duration) / 30).toFixed(1))]);
/** Words that somebody types in after the word with this number. */
const typeIn = (after: number, text: string) => {
  const { transcript, added } = withTypedIn(talk, [{ after, text }], [{ start: 0, end: 20 }]);
  const before = talk.words;
  talk.words = transcript.words;
  e.run('recount_words', { assetId: 'talk', before });
  e.run('caption_late_words', { words: added.map((r) => ({ assetId: 'talk', ...r })) });
};

beforeEach(() => {
  talk = { assetId: 'talk', language: 'en', provider: 'x', words: spoken('We open at five. Then the oven gets hot and we bake.') };
  e = new Editor({ transcripts: { talk } });
  e.project = { ...e.project, assets: { ...e.project.assets, talk: makeAsset({ id: 'talk', kind: 'video', name: 'Talk.mov', duration: 20, width: 1920, height: 1080, fps: 30, status: 'ready', hasAudio: true, hasTranscript: true }) } };
  e.run('add_clip', { assetId: 'talk', at: 0, from: 0, to: 12 });
  e.run('add_captions', { preset: 'clean', maxWords: 6 });
});

describe('words that a transcript got later', () => {
  it('get a caption of their own in a pause, and the others stay', () => {
    const [first, ...rest] = captions();
    expect(first).toEqual(['We open at five.', 0, 1.9]);
    typeIn(3, 'Nobody sleeps.');
    const [same, late, ...others] = captions();
    expect([same, others]).toEqual([['We open at five.', 0, 1.6], rest]);
    expect(late![0]).toBe('Nobody sleeps.');
    expect(e.track('captions').clips[1]!.caption!.words.map((w) => w.ref)).toEqual(['talk:4', 'talk:5']);
    expect(undo(e.project, e.history)!.project.sequences[e.project.activeSequenceId]!.tracks.find((t) => t.role === 'captions')!.clips).toHaveLength(rest.length + 1);
  });

  it('go into the sentence they belong to, with the looks and the marks of the words beside them', () => {
    talk.words = talk.words.map((w, i) => (i === 3 ? { ...w, text: 'five' } : w));
    e.run('add_captions', {});
    const { id } = e.track('captions').clips[0]!;
    e.run('edit_caption', { clipId: id, emphasize: [1] });
    e.run('set_caption_style', { clipIds: [id], style: { fill: '#ffee00' } });
    typeIn(3, 'every day.');
    const [longer] = e.track('captions').clips;
    expect(captions()[0]![0]).toBe('We open at five every day.');
    expect(longer!.caption!.words[1]!.emphasis).toBe(true);
    expect(longer!.caption!.style.fill).toBe('#ffee00');
  });

  it('reach every timeline that has captions of them, and none without captions', () => {
    e.run('duplicate_sequence', { name: 'Two' });
    e.run('create_sequence', { name: 'Bare', aspect: '9:16', activate: true });
    e.run('add_clip', { assetId: 'talk', at: 0, from: 0, to: 12 });
    const open = e.project.activeSequenceId;
    typeIn(3, 'Nobody sleeps.');
    expect(e.project.activeSequenceId).toBe(open);
    const said = Object.values(e.project.sequences).map((s) => [s.name, s.tracks.filter((t) => t.role === 'captions').flatMap((t) => t.clips.map((c) => c.name)).includes('Nobody sleeps.')]);
    expect(said.filter(([, has]) => has)).toHaveLength(2);
    expect(said.find(([name]) => name === 'Bare')).toEqual(['Bare', false]);
  });
});

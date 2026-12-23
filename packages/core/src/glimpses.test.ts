import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { shotStarts, withoutGlimpses } from './glimpses';
import { sourceTimeAt } from './timeline';
import type { Range } from './transcripts';
import type { Transcript } from './types';

const said = (...words: [text: string, start: number, end: number][]): Transcript => ({ assetId: 'ast_wide', language: 'en', provider: 'test', words: words.map(([text, start, end]) => ({ text, start, end })) });

/** Ten seconds of a recording in which the camera changes at these seconds. */
function make(scenes: number[], transcript: Transcript, reactions: Range[] = []): Editor {
  const e = new Editor({ transcripts: { ast_wide: { ...transcript, reactions } } });
  e.project = { ...e.project, assets: { ...e.project.assets, ast_wide: { ...e.project.assets.ast_wide!, scenes } } };
  e.run('add_clip', { assetId: 'ast_wide', to: 10 });
  return e;
}

const talk = said(['So', 1, 1.2], ['it', 1.2, 1.4], ['works.', 1.4, 2], ['Really', 5, 5.4], ['well.', 5.4, 6]);
const moved = (e: Editor, start: number, end: number, reactions = false) => withoutGlimpses(e.project, e.seq, e.options.transcripts!, [{ start, end }], reactions).map((r) => [r.start, r.end].map((v) => Math.round(v * 1000) / 1000))[0];

describe('withoutGlimpses', () => {
  it('moves a cut onto the change of camera beside it', () => {
    expect(moved(make([4.96], talk), 2.1, 4.9)).toEqual([2.1, 4.967]);
    expect(moved(make([2.04], talk), 2.1, 4.9)).toEqual([2.033, 4.9]);
    expect(moved(make([2.04, 4.96], talk), 2.1, 4.9)).toEqual([2.033, 4.967]);
  });

  it('leaves a cut alone that lies further away, or has the change inside of it', () => {
    expect(moved(make([1.5, 3, 5.5], talk), 2.1, 4.9)).toEqual([2.1, 4.9]);
  });

  it('never cuts into a word', () => {
    expect(moved(make([1.8, 5.2], talk), 2.1, 4.9)).toEqual([2.1, 4.9]);
  });

  it('keeps a laugh, unless laughs are cut out as well', () => {
    const e = make([2.3], talk, [{ start: 2.2, end: 3 }]);
    expect(moved(e, 2.6, 4.9)).toEqual([2.6, 4.9]);
    expect(moved(e, 2.6, 4.9, true)).toEqual([2.3, 4.9]);
  });

  it('counts the ends of clips as changes too', () => {
    const e = make([], talk);
    e.run('add_clip', { assetId: 'ast_tall', at: 10, to: 3 });
    expect(moved(e, 6.1, 9.9)).toEqual([6.1, 10]);
  });
});

describe('shotStarts', () => {
  it('names the first frame that shows the new shot', () => {
    const e = make([2.04, 4.96], talk);
    const [clip] = e.track('main').clips;
    expect(shotStarts(e.project, e.seq)).toEqual([0, 61, 149, 300]);
    for (const [frame, at] of [[61, 2.04], [149, 4.96]] as const) {
      expect(sourceTimeAt(clip!, frame, 30)).toBeGreaterThanOrEqual(at);
      expect(sourceTimeAt(clip!, frame - 1, 30)).toBeLessThan(at);
    }
  });
});

describe('edits that cut speech', () => {
  /** The pictures that are seen one after the other, as the number of the shot and how many frames of it. */
  const seen = (e: Editor, scenes: number[]) => {
    const runs: [shot: number, frames: number][] = [];
    for (const clip of e.track('main').clips) {
      for (let f = 0; f < clip.duration; f++) {
        const shot = scenes.filter((at) => at <= sourceTimeAt(clip, f, 30)).length;
        if (f && runs.at(-1)![0] === shot) runs.at(-1)![1]++;
        else runs.push([shot, 1]);
      }
    }
    return runs;
  };

  it('leave no frame of another shot beside a pause', () => {
    const scenes = [4.96];
    const e = make(scenes, talk);
    e.run('tighten_speech', { maxPause: 0.5, keep: 0.1, fillers: false });
    expect(seen(e, scenes)).toEqual([[0, 36], [1, 34]]);
    // Without knowing where the camera changes, two frames of the shot before are left.
    const blind = make([], talk);
    blind.run('tighten_speech', { maxPause: 0.5, keep: 0.1, fillers: false });
    expect(seen(blind, scenes)).toEqual([[0, 36], [0, 2], [1, 34]]);
  });

  it('leave none beside words that are cut out', () => {
    const scenes = [5.05];
    const e = make(scenes, said(['So', 1, 2], ['um', 2.4, 4.8], ['yes.', 5.1, 6]));
    e.run('cut_words', { words: [{ assetId: 'ast_wide', from: 1, to: 1 }] });
    expect(seen(e, scenes).every(([, frames]) => frames > 15)).toBe(true);
  });

  it('leave none where the AI cuts by times it has read, while the marks of a person are exact', () => {
    const cut = (actor: 'ai' | 'human', start: number) => {
      const e = make([], talk);
      e.run('add_clip', { assetId: 'ast_tall', at: 10, to: 3 });
      e.run('delete_ranges', { ranges: [{ start: 6.1, end: 9.9 }, { start, end: 12 }] }, { actor });
      return e.layout('main');
    };
    expect(cut('human', 10.1)).toEqual([[0, 183], [183, 186], [186, 189], [189, 219]]);
    expect(cut('ai', 10.1)).toEqual([[0, 183], [183, 213]]);
    // A quick shot is no mistake.
    expect(cut('ai', 10.3)).toEqual([[0, 183], [183, 192], [192, 222]]);
  });

  it('change the size of the picture together with the camera', () => {
    const e = make([5.2], talk);
    e.run('punch_ins', { splitSentences: true, minSeconds: 1 });
    expect(e.layout('main')).toEqual([[0, 156], [156, 300]]);
  });
});

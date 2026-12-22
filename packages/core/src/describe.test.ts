import { describe, expect, it } from 'vitest';
import { makeClip, makeProject, makeSequence, makeTrack } from './defaults';
import { describeSequence } from './describe';

/** Ten shots of two seconds with a second between them, and a caption on each. */
function shots() {
  const main = makeTrack('video', { id: 'trk_main', name: 'Main', role: 'main' });
  const captions = makeTrack('video', { id: 'trk_captions', name: 'Captions', role: 'captions' });
  for (let i = 0; i < 10; i++) {
    main.clips.push(makeClip('video', { id: `clp_shot${i}`, start: i * 90, duration: 60, name: `Shot ${i}` }));
    captions.clips.push(makeClip('caption', { id: `clp_words${i}`, start: i * 90, duration: 60, name: `words ${i}` }));
  }
  return makeSequence({ tracks: [main, captions], fps: 30 });
}

describe('the timeline in words', () => {
  const project = makeProject('Test', 'edit');

  it('lists every clip and the gaps between them', () => {
    const text = describeSequence(project, shots());
    expect(text.match(/clp_shot/g)).toHaveLength(10);
    expect(text).toContain('(gap 2-3)');
    expect(text).not.toContain('outside this stretch');
  });

  it('keeps to a stretch, says how much it leaves out, and does not call that a gap', () => {
    const text = describeSequence(project, shots(), { captions: true, from: 6, to: 12 });
    expect(text.match(/clp_\w+/g)).toEqual(['clp_words2', 'clp_words3', 'clp_shot2', 'clp_shot3']);
    expect(text.match(/\(8 more outside this stretch\)/g)).toHaveLength(2);
    expect(text.match(/gap [\d.-]+/g)).toEqual(['gap 5-6', 'gap 8-9']);
  });

  it('gives the words of a stretch in one line when nobody asks for single captions', () => {
    const line = describeSequence(project, shots(), { from: 0, to: 4 }).split('\n').find((l) => l.startsWith('trk_captions'))!;
    expect(line).toContain('10 captions');
    expect(line).toContain('words 0 | words 1"');
    expect(line).not.toContain('words 2');
  });
});

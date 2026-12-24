import { makeClip, makeProject, makeSequence, makeTrack, SMALL_PRINT, titlePreset, type Project } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { countWords } from '../../../studios/ads/craft/wording';
import { staysFrom } from '../stay';
import { localIdeas, type IdeaGroup } from './ideas';
import { firstWords, hasBlank, revealed, secondsFor } from './words';

const texts = (groups: IdeaGroup[]) => groups.flatMap((g) => g.ideas.map((i) => i.text));

function withProduct(kind: Project['kind'] = 'ad'): Project {
  const project = makeProject('Test', kind);
  Object.assign(project.ad.product, { name: 'Halden Carbon Steel Pan', callIt: 'the Halden pan', price: '$89', offer: '20% off until Sunday' });
  project.ad.product.audiences = [{ id: 'a1', name: 'home cooks', pains: ['eggs sticking to the pan'], desires: ['clean a pan in ten seconds'], language: [], awareness: 'problem' }];
  return project;
}

const line = (text: string, start: number) => ({ text, start, end: start + 2, speaker: undefined, words: countWords(text), gap: 0.2, level: null, reaction: null });

describe('localIdeas', () => {
  it('always has something to offer, even for an empty project', () => {
    for (const kind of ['ad', 'clip', 'edit'] as const) for (const purpose of ['hook', 'offer', 'cta'] as const) {
      expect(texts(localIdeas(purpose, makeProject('Empty', kind), [])).length).toBeGreaterThan(4);
    }
  });

  it('never shows an unfilled slot or more words than can be read', () => {
    for (const project of [withProduct(), makeProject('Empty', 'clip')]) for (const purpose of ['hook', 'offer', 'cta'] as const) {
      for (const text of texts(localIdeas(purpose, project, []))) {
        expect(text).not.toMatch(/[{}]/);
        expect(countWords(text)).toBeLessThanOrEqual(10);
      }
    }
  });

  it('states the real offer first and keeps terms to be filled in apart', () => {
    const groups = localIdeas('offer', withProduct(), []);
    expect(groups.map((g) => g.title)).toEqual(['What you offer', 'To fill in']);
    expect(groups[0]!.ideas[0]).toMatchObject({ text: '*20% off until Sunday*', sure: true });
    expect(texts(groups).join()).toContain('$89');
    expect(groups[1]!.ideas.every((i) => hasBlank(i.text))).toBe(true);
  });

  it('works a short topic into the lines, and leaves a whole sentence to the AI', () => {
    const project = makeProject('Coffee', 'clip');
    const about = (typed: string) => localIdeas('hook', project, [], typed).find((g) => g.title.startsWith('About'));
    expect(about('sour espresso.')!.title).toBe('About sour espresso');
    expect(about('sour espresso.')!.ideas.every((i) => i.text.toLowerCase().includes('sour espresso'))).toBe(true);
    expect(about('why most people clean their machine too late')).toBeUndefined();
  });

  it('starts with the headline of the clip that is open', () => {
    const project = makeProject('Podcast', 'clip');
    const candidate = { assetId: 'a', start: 0, end: 30, title: '', hookLine: '', why: '', scores: {}, warnings: [], opening: null, origin: 'ai' as const };
    project.clip.candidates = [
      { ...candidate, id: 'c1', headline: 'He lost the house first', score: 90, status: 'suggested', sequenceId: null },
      { ...candidate, id: 'c2', headline: 'Never sign this page', score: 60, status: 'made', sequenceId: project.activeSequenceId },
      { ...candidate, id: 'c3', headline: 'Not this one', score: 95, status: 'rejected', sequenceId: null },
    ];
    expect(texts(localIdeas('hook', project, []))[0]).toBe('Never sign this page');
    project.clip.candidates[1]!.sequenceId = null;
    const ideas = texts(localIdeas('hook', project, []));
    expect(ideas[0]).toBe('He lost the house first');
    expect(ideas).not.toContain('Not this one');
  });

  it('uses short lines people say in the video', () => {
    const [first] = localIdeas('hook', makeProject('Talk', 'edit'), [line('So I bought the cheap one.', 0), line('It cost me four thousand dollars in one night.', 3), line('That was fun.', 6)]);
    expect(first!.title).toBe('From this video');
    expect(first!.ideas.map((i) => i.text)).toContain('It cost me four thousand dollars in one night');
  });
});

it('does not let anything new stand on black after the video, or go just before its end', () => {
  const card = makeClip('solid', { id: 'card', start: 0, duration: 600 });
  const seq = makeSequence({ id: 'seq', fps: 30, tracks: [makeTrack('video', { id: 'main', role: 'main', clips: [card] })] });
  // It would take 4.3 seconds to read, and three are left of the closing card.
  expect(staysFrom(seq, 17, 4.3)).toBe(3);
  expect(staysFrom(seq, 16.6, 3)).toBeCloseTo(3.4);
  expect(staysFrom(seq, 12, 3)).toBe(3);
  expect([staysFrom(seq, 20, 3), staysFrom(seq, 19.6, 3), staysFrom(makeSequence({ id: 'empty' }), 0, 3)]).toEqual([3, 3, 3]);
});

describe('revealed', () => {
  it('keeps every letter and line break, and marks what is still hidden', () => {
    expect(revealed('one *two*\nthree four', 'words', 0.5)).toBe('one two\n*three four*');
    expect(revealed('one two\nthree', 'words', 0.34)).toBe('one two\n*three*');
    expect(revealed('ab cd', 'chars', 0.5)).toBe('ab* cd*');
    expect(revealed('ab cd', 'chars', 1)).toBe('ab cd');
    expect(revealed('ab\ncd', 'chars', 0)).toBe('*ab*\n*cd*');
  });
});

it('offers the line that every video needs as small print, and next the one that is still missing', () => {
  const required = ['Contains 180 mg caffeine per can', 'Paid partnership with Halden'].map((text) => ({ id: text, text, seconds: 2 }));
  const [small, headline] = [titlePreset(SMALL_PRINT), titlePreset('headline')];
  expect(firstWords(small, required, [])).toBe(required[0]!.text);
  expect(firstWords(small, required, [required[0]!.text])).toBe(required[1]!.text);
  expect(firstWords(small, required, required.map((r) => r.text))).toBe(required[0]!.text);
  expect([firstWords(small, [], []), firstWords(headline, required, [])]).toEqual([small.sample, headline.sample]);
});

it('gives longer titles more time', () => {
  expect(secondsFor('Shop now')).toBe(3);
  expect(secondsFor('nine words are about as many as one title')).toBeCloseTo(4);
});

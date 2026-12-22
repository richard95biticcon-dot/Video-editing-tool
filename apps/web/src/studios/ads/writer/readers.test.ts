import { describe, expect, it, vi } from 'vitest';
import { readAngle } from './angles';
import { readHook, readVerdict } from './hooks';
import { readFact } from './product';
import { readBeat, readVersion } from './script';
import { readShot } from './storyboard';

const hook = { pattern_id: 'not-a-pattern', spoken: ' "Flip your pan over." ', on_screen: 'see that?.', first_frame: 'A hand flips a pan.', shot_id: 'nope' };
const assets = {
  clip: { id: 'clip', kind: 'video', status: 'ready', duration: 12 },
  song: { id: 'song', kind: 'audio', status: 'ready', duration: 30 },
  broken: { id: 'broken', kind: 'video', status: 'error', duration: 0 },
} as unknown as Parameters<typeof readShot>[2];

// The readers need nothing of the app around them.
vi.mock('../../../ai/claude', () => ({ ask: vi.fn(), material: (_: string, text: string) => text }));

describe('what comes back from Claude', () => {
  it('keeps a hook whose pattern and shot do not exist, without them', () => {
    expect(readHook(hook)).toEqual({ patternId: null, verbal: 'Flip your pan over.', onScreen: 'see that?', visual: 'A hand flips a pan.', shotId: null });
    expect(readHook({ ...hook, spoken: '  ' })).toBeNull();
    expect(readHook({ spoken: 'Half a reply' })).toBeNull();
  });
  it('holds every part of a verdict to its limit and finds the hook by its number', () => {
    const verdict = { number: 2, stop: 99, specific: -4, viewer: 10, spoken: 8, layers: 9, true: 7, reason: 'It is clear.' };
    const read = readVerdict(verdict, [{ id: 'a' }, { id: 'b' }]);
    expect(read).toMatchObject({ hookId: 'b', score: 35 + 0 + 10 + 8 + 9 + 7 });
    expect(readVerdict({ ...verdict, number: 3 }, [{ id: 'a' }, { id: 'b' }])).toBeNull();
  });
  it('ticks a fact only when its words are on the page', () => {
    const fact = { field: 'benefits', text: 'Eggs slide right off', proof_kind: null, source: '', evidence: 'the eggs slide right off' };
    expect(readFact(fact, 'After a week the eggs slide right off.')).toMatchObject({ on: true, by: 'claude' });
    expect(readFact({ ...fact, text: 'Lasts a hundred years', evidence: 'lasts a hundred years' }, 'After a week the eggs slide right off.')).toMatchObject({ on: false });
    expect(readFact({ ...fact, field: 'horoscope' }, '')).toBeNull();
  });
  it('gives a beat its time and leaves out a shot nobody knows', () => {
    const beat = { role: 'demo', name: 'Watch', voice: ' One egg. ', on_screen: 'day 90.', picture: 'An egg slides.', shot_id: 'nope', source: 'footage' };
    expect(readBeat(beat, 4)).toMatchObject({ role: 'demo', vo: 'One egg.', overlay: 'day 90', shotId: null, seconds: 4 });
    expect(readBeat({ ...beat, role: 'chorus' }, 4)).toBeNull();
    expect(readVersion({ voice: '', on_screen: '', picture: 'x', shot_id: '' })).toBeNull();
  });
  it('takes no picture that is not there or cannot be used', () => {
    const shot = { id: 'b1', asset_id: 'clip', start: 40, source: 'footage', picture: 'An egg slides.', search: '', why: '' };
    const ids = new Set(['b1']);
    expect(readShot(shot, ids, assets)).toMatchObject({ assetId: 'clip', start: 11.5 });
    for (const asset_id of ['song', 'broken', 'made up', null]) expect(readShot({ ...shot, asset_id }, ids, assets), String(asset_id)).toMatchObject({ assetId: null, start: 0 });
    expect(readShot({ ...shot, id: 'b2' }, ids, assets)).toBeNull();
  });
  it('reads an angle for a group of people it knows by name', () => {
    const angle = { pattern_id: 'nope', title: 'The two-year pan', premise: 'A cheap pan is not cheap.', awareness: 'problem', people: 'People who cook every evening', proof: 'price' };
    expect(readAngle(angle, [{ id: 'aud', name: 'people who cook every evening' }])).toMatchObject({ patternId: 'custom', audienceId: 'aud' });
    expect(readAngle({ ...angle, premise: '' }, [])).toBeNull();
  });
});

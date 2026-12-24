import { describe, expect, it, vi } from 'vitest';
import { Film } from '../review/testing';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { whyNot } = await import('./facts');
const { formatOf } = await import('./settings');

const stop = (f: Film) => whyNot(f.project, f.seq, formatOf('srt'), 'all', [], f.transcripts);

describe('a file of captions', () => {
  it('needs words, not captions in the picture', () => {
    const f = Film.finished('clip');
    expect(stop(f)).toBeNull();
    f.run('delete_clips', { clipIds: f.track('captions').clips.map((c) => c.id) });
    expect(stop(f)).toBeNull();
  });

  it('says whether nobody has listened yet, or nobody speaks', () => {
    const f = new Film('clip');
    f.run('add_clip', { assetId: 'talk', at: 0, duration: 5 });
    f.transcripts = {};
    expect(stop(f)).toBe('Its words are still being loaded.');
    expect(stop(f.asset('talk', { hasTranscript: false }))).toBe('Its words are still being loaded.');
    expect(stop(f.unheard('talk'))).toBe('What is said in it was not written down yet.');
    f.asset('talk', { hasTranscript: false }).transcripts = { talk: { assetId: 'talk', language: 'en', provider: 'test', words: [] } };
    expect(stop(f)).toBe('Nobody speaks in it, and it has no captions.');
    f.run('set_track', { trackId: f.track('main').id, muted: true });
    expect(stop(f)).toBe('Nobody speaks in it, and it has no captions.');
  });
});

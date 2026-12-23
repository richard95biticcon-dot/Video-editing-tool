import { describe, expect, it } from 'vitest';
import { allClips } from '../timeline';
import { Editor } from './testing';

/** Two shots of an interview, and what is heard of them. */
function talk() {
  const e = new Editor();
  const [a, b] = [10, 20].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, to: from + 4 }).clipId) as [string, string];
  const soundOf = (id: string) => allClips(e.seq).find(({ clip }) => clip.kind === 'audio' && clip.linkId === e.clip(id).linkId)!.clip;
  return { e, a, b, soundOf };
}

describe('louder and quieter', () => {
  it('moves every sound from where it is, with the points of a drawn volume', () => {
    const { e, a, b } = talk();
    e.run('set_audio', { clipIds: [a], volume: -9 });
    e.run('set_keyframes', { clipId: b, path: 'audio.volume', keys: [{ t: 0, v: 0 }, { t: 1, v: -20 }, { t: 2, v: -60 }] });
    e.run('set_audio', { clipIds: [a, b], volumeBy: 3 });
    expect([e.clip(a).audio.volume, e.clip(b).keyframes['audio.volume']!.map((k) => k.v), e.lastNotes]).toEqual([-6, [3, -17, -60], []]);
    e.run('set_audio', { clipIds: [b], volumeBy: 20 });
    expect([e.clip(b).keyframes['audio.volume']!.map((k) => k.v), e.lastNotes]).toEqual([[12, 3, -60], ['"wide.mp4" is at +12 dB now, which is as loud as a clip can be.']]);
    expect(() => e.run('set_audio', { clipIds: [a], volume: 0, volumeBy: 3 })).toThrow(/both/);
  });
});

describe('pasting a look', () => {
  it('silences nothing, and lets nothing be heard twice', () => {
    const { e, a, b } = talk();
    e.run('set_color', { clipIds: [a], exposure: 0.5 });
    e.run('detach_audio', { clipId: a });
    // The first shot is muted because its sound lies beside it.
    e.run('paste_attributes', { fromClipId: a, clipIds: [b] });
    expect([e.clip(b).color.exposure, e.clip(b).audio.muted]).toEqual([0.5, false]);
    e.run('paste_attributes', { fromClipId: b, clipIds: [a] });
    expect(e.clip(a).audio.muted).toBe(true);
  });

  it('takes how it sounds from sound to sound, wherever they lie', () => {
    const { e, a, b, soundOf } = talk();
    e.run('detach_audio', { clipId: a });
    e.run('set_audio', { clipIds: [soundOf(a).id], volume: -6, highpass: 90, fadeIn: 0.5 });
    e.run('set_keyframes', { clipId: soundOf(a).id, path: 'audio.volume', keys: [{ t: 0, v: -20 }, { t: 1, v: -6 }] });
    e.run('paste_attributes', { fromClipId: a, clipIds: [b], what: ['audio', 'keyframes'] });
    expect(e.clip(b).audio).toMatchObject({ volume: -6, highpass: 90, fadeIn: 15, muted: false });
    expect(e.clip(b).keyframes['audio.volume']).toHaveLength(2);
    e.run('set_audio', { clipIds: [b], volume: -3 });
    e.run('paste_attributes', { fromClipId: b, clipIds: [a] });
    expect([soundOf(a).audio.volume, e.clip(a).audio.volume]).toEqual([-3, 0]);
  });

  it('leaves the picture alone when the look of a sound is asked for, and a sound without a look', () => {
    const { e, a, b, soundOf } = talk();
    e.run('set_clip', { clipIds: [b], scale: 1.4 });
    e.run('detach_audio', { clipId: a });
    e.run('paste_attributes', { fromClipId: soundOf(a).id, clipIds: [b] });
    expect(e.clip(b).transform.scale).toBe(1.4);
    e.run('paste_attributes', { fromClipId: b, clipIds: [a, soundOf(a).id] });
    expect([e.clip(a).transform.scale, soundOf(a).transform.scale]).toEqual([1.4, 1]);
  });

  it('can be taken from a clip on a locked track, and says when a sound could not get it', () => {
    const { e, a, b, soundOf } = talk();
    e.run('detach_audio', { clipId: b });
    e.run('set_track', { trackId: e.track('voice').id, locked: true });
    e.run('set_audio', { clipIds: [a], volume: -9 });
    e.run('paste_attributes', { fromClipId: a, clipIds: [b] });
    expect([soundOf(b).audio.volume, e.lastNotes]).toEqual([0, ['The sound of "wide.mp4" stayed as it is, because "Voice" is locked.']]);
    e.run('paste_attributes', { fromClipId: soundOf(b).id, clipIds: [a] });
    expect(e.clip(a).audio.volume).toBe(0);
  });
});

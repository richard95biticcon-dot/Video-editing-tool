import { describe, expect, it } from 'vitest';
import { gainOf } from '../buses';
import { clipEnd, findClip, heardTracks } from '../timeline';
import type { Clip } from '../types';
import { Editor } from './testing';
import { cut, film } from './testingTalk';

/** What a shot is heard with: its own sound, or the one beside it on a track of its own. In decibels, null for what is silent. */
function heard(e: Editor, shot: Clip): { on: string; level: number; pan: number[] } | null {
  const { assets } = e.project;
  const [found] = heardTracks(e.seq, assets).flatMap((track) => track.clips
    .filter((c) => c.enabled && !c.audio.muted && (c.id === shot.id || (c.kind === 'audio' && c.linkId === shot.linkId && c.assetId === shot.assetId)) && c.start < clipEnd(shot) && clipEnd(c) > shot.start)
    .map((c) => ({ on: track.name, level: c.audio.volume + gainOf(e.seq, track, assets), pan: [c.audio.pan + track.pan, ...(c.keyframes['audio.pan'] ?? []).map((k) => k.v + track.pan)] })));
  return found ?? null;
}

describe('a sound that leaves its picture', () => {
  const ways: [string, (e: Editor, shot: Clip) => void][] = [
    ['nothing', () => {}],
    ['the shot is off', (e, { id }) => e.run('set_clip', { clipIds: [id], enabled: false })],
    ['its track is silent', (e) => e.run('set_track', { trackId: e.track('main').id, muted: true })],
    ['its track is turned down', (e) => e.run('set_track', { trackId: e.track('main').id, volume: -12 })],
    ['its track lies on one side', (e) => e.run('set_track', { trackId: e.track('main').id, pan: -0.4 })],
    ['the voices are turned up', (e) => e.run('set_track', { trackId: e.track('voice').id, volume: 3 })],
    ['the voices are silent', (e) => e.run('set_track', { trackId: e.track('voice').id, muted: true })],
    ['it wanders', (e, { id }) => e.run('set_keyframes', { clipId: id, path: 'audio.pan', keys: [{ t: 0, v: -1 }, { t: 3, v: 1 }] })],
  ];
  it.each(ways)('is heard as before when %s', (_, prepare) => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', from: 5, to: 9 });
    prepare(e, e.clip(clipId));
    const before = heard(e, e.clip(clipId));
    e.run('detach_audio', { clipId });
    const shot = e.clip(clipId);
    const after = heard(e, shot);
    expect([shot.audio.muted, Object.keys(shot.keyframes)]).toEqual([true, []]);
    if (_ === 'the voices are silent') return expect(after).toBeNull();
    expect(after && { ...after, on: '' }).toEqual(before && { ...before, on: '' });
    expect(after?.on ?? 'Voice').toBe('Voice');
    expect(e.lastNotes).toEqual(_ === 'its track is silent' ? ['The sound of "wide.mp4" is silent, as it was on "Main".'] : []);
  });

  it('stays switched off when another camera is shown instead', () => {
    const e = film({});
    cut(e);
    const [shot] = e.track('main').clips;
    // A shot that is heard itself, on a track that somebody has silenced.
    const other = e.run('add_clip', { assetId: shot!.assetId!, from: 20, to: 24, mode: 'append' }).clipId;
    e.run('set_track', { trackId: e.track('main').id, muted: true });
    e.run('show_camera', { clipIds: [other], assetId: e.track('main').clips.find((c) => c.assetId !== shot!.assetId)!.assetId! });
    const sound = e.seq.tracks.flatMap((t) => (t.kind === 'audio' ? t.clips : [])).find((c) => c.linkId === e.clip(other).linkId && c.assetId === shot!.assetId);
    expect(sound?.audio.muted).toBe(true);
  });

  it('goes to the effects when nobody speaks in it, so that no music makes way for a street', () => {
    const e = new Editor();
    e.project = { ...e.project, assets: { ...e.project.assets, ast_tall: { ...e.project.assets.ast_tall!, voiced: 0 } } };
    const { clipId } = e.run('add_clip', { assetId: 'ast_tall' });
    const { clipId: sound } = e.run('detach_audio', { clipId });
    expect(findClip(e.seq, sound)!.track.role).toBe('sfx');
  });
});

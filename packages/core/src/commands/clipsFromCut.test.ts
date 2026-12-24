import { beforeEach, describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { cutInUse, cutsOf, momentOn, momentShows, saidOnCut, shotsOn } from '../fromCut';
import { headlineOf } from '../headlines';
import { sequenceDuration } from '../timeline';
import type { FaceTrack, Transcript } from '../types';
import { lossesOf } from './renewClips';
import { Editor } from './testing';

/** A sentence of eight words every four seconds. */
const words = Array.from({ length: 240 }, (_, i) => ({ text: i % 8 === 7 ? `end${i}.` : `w${i}`, start: i * 0.5, end: i * 0.5 + 0.4 }));
const transcripts: Record<string, Transcript> = { rec: { assetId: 'rec', language: 'en', provider: 'x', words } };
const faces = (x: number): FaceTrack => ({ interval: 0.5, samples: Array.from({ length: 260 }, () => [{ x, y: 0.4, w: 0.14, h: 0.26, talk: 0.5 }]) });

let e: Editor;
let cut: string;
/** What is on a track: the file, its second there, and the seconds it is on. */
const on = (role: string) => e.track(role as 'main').clips.map((c) => [c.assetId, Math.round(c.sourceIn * 10) / 10, Math.round(c.duration / 3) / 10]);
const suggest = (moment: object) => e.run<{ candidates: { id: string }[] }>('add_candidates', { assetId: 'rec', candidates: [{ title: 'The rent', headline: 'Eleven pounds', score: 80, ...moment }] }).candidates[0]!.id;
const make = (id: string) => e.run<{ sequences: { sequenceId: string; name: string; seconds: number }[] }>('build_clips', { candidateIds: [id] }).sequences[0]!;

/** Two cameras and a recorder: 0 to 20 on camera one, 30 to 60 on camera two, 60 to 100 on camera one again. The cameras began five and three seconds earlier. */
beforeEach(() => {
  e = new Editor({ transcripts });
  const file = { duration: 130, width: 1920, height: 1080, fps: 30, hasAudio: true, status: 'ready' as const };
  e.project = { ...e.project, assets: { ...e.project.assets,
    rec: makeAsset({ ...file, id: 'rec', kind: 'audio', name: 'ZOOM0012.WAV', duration: 120, hasTranscript: true, width: undefined, height: undefined, fps: undefined } as never),
    one: makeAsset({ ...file, id: 'one', kind: 'video', name: 'One.mp4', faces: faces(0.3) }), two: makeAsset({ ...file, id: 'two', kind: 'video', name: 'Two.mp4', faces: faces(0.7) }),
  } };
  e.run('set_sequence', { aspect: '16:9', name: 'Episode 12' });
  for (const [camera, ahead, at, from, to] of [['one', 5, 0, 0, 20], ['two', 3, 20, 30, 60], ['one', 5, 50, 60, 100]] as const) {
    e.run('add_clip', { assetId: camera, at, from: from + ahead, to: to + ahead });
    e.run('add_clip', { assetId: 'rec', role: 'voice', at, from, to });
  }
  for (const clip of e.track('main').clips) e.run('set_audio', { clipIds: [clip.id], muted: true });
  cut = e.project.activeSequenceId;
  e.run('set_clip_settings', { recipe: { layout: 'follow', punchIns: false, smoothJumps: false, removeSilences: false, removeFillers: false } });
});

describe('a clip out of a finished cut', () => {
  it('has the cameras of the cut and the sound of the recorder, in its own shape', () => {
    const { sequenceId, name, seconds } = make(suggest({ start: 48, end: 72 }));
    expect([name, e.seq.id, e.seq.width, e.seq.height]).toEqual(['The rent', sequenceId, 1080, 1920]);
    expect(seconds).toBeCloseTo(24.1, 0);
    expect(on('main')).toEqual([['two', 50.9, 12.1], ['one', 65, 12.1]]);
    expect(on('voice').map(([file]) => file)).toEqual(['rec', 'rec']);
    // Who is at the side is brought into the narrow frame.
    expect(e.track('main').clips.map((c) => Math.sign(c.transform.x))).toEqual([-1, 1]);
    expect(e.track('captions').clips.flatMap((c) => c.caption!.words.map((w) => w.text))).toHaveLength(48);
    expect(headlineOf(e.seq)!.text!.text).toBe('Eleven pounds');
    expect(e.seq.built!.clip).toMatchObject({ cut, work: [] });
    expect(sequenceDuration(e.project.sequences[cut]!)).toBe(90 * 30);
  });

  it('leaves out what was cut out there', () => {
    make(suggest({ start: 12, end: 36 }));
    expect(on('voice').map(([file, , seconds]) => [file, Math.round(Number(seconds))])).toEqual([['rec', 8], ['rec', 6]]);
    const gone = suggest({ start: 22, end: 29, title: 'Cut out' });
    const { sequenceId } = make(gone);
    expect(e.lastNotes.join()).toContain('most of it was cut out of "Episode 12"');
    expect([e.project.sequences[sequenceId]!.built!.clip!.cut, on('voice').map(([, from]) => from)]).toEqual([undefined, [21.9]]);
  });

  it('is measured by what is left there, and by everybody who is heard', () => {
    const moment = (id: string) => e.project.clip.candidates.find((c) => c.id === id)!;
    // Somebody else has a microphone of their own, which began ten seconds later and was not listened to by the first one.
    const guest = [12, 16, 40, 44].flatMap((at) => ['And', 'then', `we${at}`, `left${at}.`].map((text, i) => ({ text, start: at + i * 0.5 - 9.75, end: at + i * 0.5 - 9.35 })));
    const both = { ...transcripts, guest: { assetId: 'guest', language: 'en', provider: 'x', words: guest } };
    e.project = { ...e.project, assets: { ...e.project.assets, guest: makeAsset({ id: 'guest', kind: 'audio', name: 'Guest.wav', duration: 120, hasAudio: true, status: 'ready' }) } };
    e.run('add_clip', { assetId: 'guest', role: 'voice', trackId: e.run<{ trackId: string }>('add_track', { kind: 'audio', role: 'voice' }).trackId, at: 20, from: 20, to: 50 });
    const said = saidOnCut(e.project, cutInUse(e.project)!, both);
    expect(said.map((w) => w.start).every((at) => at < 20 || (at >= 30 && at < 100))).toBe(true);
    // At second 40 of the recorder, 30 of the cut, and 30 of the guest.
    expect(said.filter((w) => w.assetId === 'guest').map((w) => [w.text, Math.round(w.start * 100) / 100])).toEqual([['And', 40.25], ['then', 40.75], ['we40', 41.25], ['left40.', 41.75], ['And', 44.25], ['then', 44.75], ['we44', 45.25], ['left44.', 45.75]]);
    // What was cut out is no place to begin.
    const { start, hookLine } = moment(suggest({ start: 28.2, end: 48 }));
    expect([start, hookLine.split(' ')[0]]).toEqual([30, 'w60']);
  });

  it('opens on its teaser', () => {
    make(suggest({ start: 48, end: 72, opening: { start: 64, end: 68 } }));
    expect(on('main').map(([file, from, seconds]) => [file, Math.round(Number(from)), Math.round(Number(seconds))])).toEqual([['one', 69, 4], ['two', 51, 12], ['one', 65, 12]]);
  });

  it('punches in where a sentence starts, with the recorder in step', () => {
    e.track('main').clips.forEach((camera, i) => e.run('link_clips', { clipIds: [camera.id, e.track('voice').clips[i]!.id], action: 'link' }));
    e.run('set_clip_settings', { recipe: { punchIns: true } });
    make(suggest({ start: 48, end: 72 }));
    const [shots, sounds] = [e.track('main').clips, e.track('voice').clips];
    expect(shots.length).toBeGreaterThan(4);
    expect(sounds.map((c) => [c.start, c.duration, c.linkId])).toEqual(shots.map((c) => [c.start, c.duration, c.linkId]));
    // Another camera starts wide again.
    expect(shots.map((c) => `${c.assetId}${c.motionLoop ? ' near' : ''}`)).toEqual(['two', 'two near', 'two', 'one', 'one near', 'one']);
  });

  it('is asked for, or chosen where the recording is only sound', () => {
    expect(cutsOf(e.project).map((c) => [c.seq.id, c.assetId])).toEqual([[cut, 'rec']]);
    expect(cutInUse(e.project)?.seq.id).toBe(cut);
    e.run('set_clip_settings', { sourceAssetId: 'rec', fromCut: null });
    expect(cutInUse(e.project)).toBeNull();
    make(suggest({ start: 48, end: 72 }));
    expect([e.seq.built!.clip!.cut, on('voice').length]).toEqual([undefined, 1]);
    // What was made is no cut to make clips from.
    expect(cutsOf(e.project)).toHaveLength(1);
    e.run('set_clip_settings', { sourceAssetId: 'one', fromCut: null });
    e.run('set_clip_settings', { fromCut: cut });
    expect([e.project.clip.sourceAssetId, cutInUse(e.project)?.seq.id]).toEqual(['rec', cut]);
    e.run('set_clip_settings', { sourceAssetId: 'one' });
    expect([e.project.clip.fromCut, cutInUse(e.project)]).toEqual([undefined, null]);
    e.run('create_sequence', { name: 'Empty' });
    expect(() => e.run('set_clip_settings', { fromCut: e.project.activeSequenceId })).toThrow('Nobody is heard');
  });

  it('is made again from the cut as it is now, and says what of somebody\'s work that costs', () => {
    e.run('add_text', { text: 'Ruth Adler', at: 42, duration: 4 });
    const moment = suggest({ start: 48, end: 72 });
    const { sequenceId } = make(moment);
    const lost = () => lossesOf(e.project, e.project.sequences[sequenceId]!, e.project.clip.candidates.find((c) => c.id === moment)!).lost;
    expect(e.track('overlay').clips.map((c) => c.text?.text)).toContain('Ruth Adler');
    expect(lost()).toEqual([]);
    e.run('set_clip', { clipIds: [e.track('main').clips[0]!.id], scale: 1.4 });
    e.run('add_text', { text: 'My own', at: 1, duration: 2 });
    expect(lost()).toEqual(['How its picture was framed', '1 title ("My own")']);
    e.run('activate_sequence', { sequenceId: cut });
    e.run('delete_ranges', { ranges: [{ start: 44, end: 48 }] });
    e.run('renew_clips', { sequenceIds: [sequenceId], anyway: true });
    expect(sequenceDuration(e.project.sequences[sequenceId]!) / 30).toBeCloseTo(20.1, 0);
  });
});

it('knows what is seen and heard in the clip of a moment', () => {
  const moment = { assetId: 'rec', start: 48, end: 72, opening: null };
  const near = (ranges: { start: number; end: number }[]) => ranges.map((r) => [Math.round(r.start), Math.round(r.end)]);
  const shown = momentShows(e.project, moment);
  expect([shown.films.map((f) => [f.assetId, near(f.ranges)]), shown.sounds]).toEqual([[['two', [[51, 63]]], ['one', [[65, 77]]]], ['rec']]);
  expect([shown.bare, momentShows(e.project, moment, null).bare]).toEqual([false, true]);
  // What to show while the recorder plays: the camera, and its own second at that moment.
  expect(shotsOn(e.project, cutInUse(e.project)!).map((s) => [s.assetId, s.start, s.end, s.at, s.rate].map((v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)))).toEqual([
    ['one', 0, 20, 5, 1], ['two', 30, 60, 33, 1], ['one', 60, 100, 65, 1],
  ]);
  // Said twice, as a teaser before the episode as well: the whole of it counts.
  e.run('add_clip', { assetId: 'rec', role: 'voice', at: 100, from: 64, to: 68 });
  expect(momentOn(e.project, e.seq, moment)!.map(near)).toEqual([[[38, 62]]]);
});

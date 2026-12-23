import { describe, expect, it } from 'vitest';
import { clipEnd } from '../timeline';
import type { Clip, Sequence } from '../types';
import type { ForeignTimelines } from './foreign';
import { readTimelines } from './read';
import { PLAIN_OTIO, RESOLVE_OTIO } from './samples';

const read = (text: string): ForeignTimelines => readTimelines('timeline.otio', text);
const lostIn = (found: ForeignTimelines): string[] => found.lost.map((l) => `${l.what} → ${l.now} (${l.count})`);
const places = (seq: Sequence, kind: 'video' | 'audio'): string[][] => seq.tracks.filter((t) => t.kind === kind).map((t) => t.clips.map((c) => `${c.kind} ${c.name} ${c.start}-${clipEnd(c)}`));
const named = (seq: Sequence, name: string): Clip => seq.tracks.flatMap((t) => t.clips).find((c) => c.name === name)!;

/** One track with these things on it. */
const around = (children: unknown[], more: object = {}): string => JSON.stringify({ OTIO_SCHEMA: 'Timeline.1', name: 'T', global_start_time: { OTIO_SCHEMA: 'RationalTime.1', rate: 25, value: 0 }, tracks: { OTIO_SCHEMA: 'Stack.1', children: [{ OTIO_SCHEMA: 'Track.1', kind: 'Video', children }] }, ...more });
const range = (start: unknown, duration: unknown, rate: unknown = 25) => ({ OTIO_SCHEMA: 'TimeRange.1', start_time: { OTIO_SCHEMA: 'RationalTime.1', rate, value: start }, duration: { OTIO_SCHEMA: 'RationalTime.1', rate, value: duration } });
const clip = (name: string, start: unknown, duration: unknown, more: object = {}) => ({ OTIO_SCHEMA: 'Clip.2', name, source_range: range(start, duration), active_media_reference_key: 'DEFAULT_MEDIA', media_references: { DEFAULT_MEDIA: { OTIO_SCHEMA: 'ExternalReference.1', target_url: `${name}.mov`, available_range: range(0, 1000) } }, ...more });

describe('OpenTimelineIO from Resolve', () => {
  const found = read(RESOLVE_OTIO);
  const [seq] = found.sequences as [Sequence];

  it('lays clips one after the other, counted from the timecode of their files', () => {
    expect(seq).toMatchObject({ name: 'Cut 3', fps: 24 });
    expect(places(seq, 'video')).toEqual([['video C001.mov 0-96', 'video C001.mov 96-144', 'image Card.png 168-240']]);
    const [slow, next, card] = seq.tracks[0]!.clips as [Clip, Clip, Clip];
    expect(slow).toMatchObject({ speed: 0.5, sourceIn: 5, audio: { muted: true } });
    expect(next.sourceIn).toBeCloseTo(1000 / 24);
    expect(next.transitionIn).toMatchObject({ type: 'dissolve', duration: 24, align: 'center' });
    expect(card).toMatchObject({ enabled: false, sourceIn: 0 });
  });

  it('links pictures and sounds, and reads markers of timelines and clips', () => {
    expect(places(seq, 'audio')).toEqual([['audio C001.mov 0-96']]);
    expect(seq.tracks[1]!.clips[0]!.linkId).toBe(seq.tracks[0]!.clips[0]!.linkId);
    expect(seq.tracks[0]!.clips[1]!.linkId).toBeUndefined();
    expect(seq.markers.map((m) => [m.at, m.name, m.color])).toEqual([[24, 'Smile', '#ff5a5a'], [48, 'Price: in the offer', '#4cd07d']]);
  });

  it('does not know the size of the frame, and says what only Resolve could read', () => {
    expect(found.unsized).toEqual([seq.id]);
    expect(lostIn(found)).toEqual(['Effect "Transform" → left out (1)', 'A track for "Subtitle" → left out (1)']);
  });
});

describe('OpenTimelineIO from other tools', () => {
  const found = read(PLAIN_OTIO);
  const seq = found.sequences.find((s) => s.name === 'Story')!;

  it('finds a timeline in a collection and its rate in the clips', () => {
    expect(seq.fps).toBe(25);
    expect(places(seq, 'video')).toEqual([['video shot 1 0-50', 'video shot 2 50-75', 'sequence Split screen 75-95', 'video back 120-145']]);
    expect(places(seq, 'audio')).toEqual([['audio voice 0-50']]);
  });

  it('knows which files only give timecodes', () => {
    expect(found.media.map((m) => [m.name, m.path, m.byTimecode])).toEqual([['shot 1.mxf', '/srv/footage/shot 1.mxf', true], ['shot 2', undefined, true], ['left.mov', 'left.mov', true], ['right.mov', 'right.mov', true], ['voice.wav', 'voice.wav', true]]);
    expect(named(seq, 'shot 1').sourceIn).toBe(3600);
  });

  it('reads a frozen picture, one that runs backwards, samples and fades of a sound', () => {
    expect(named(seq, 'shot 2').speed).toBe(0);
    expect(named(seq, 'back')).toMatchObject({ speed: 1, reversed: true, sourceIn: 3 });
    expect(named(seq, 'voice')).toMatchObject({ sourceIn: 0.5, audio: { fadeIn: 10, fadeOut: 5 } });
  });

  it('makes a timeline of its own out of a stack', () => {
    const inner = found.sequences.find((s) => s.id === named(seq, 'Split screen').sequenceId)!;
    expect(places(inner, 'video')).toEqual([['video left 0-30'], ['video right 0-30']]);
    expect(named(seq, 'Split screen').sourceIn).toBe(0.2);
    expect(found.inside).toEqual([inner.id]);
    expect(lostIn(found)).toEqual(['Generator "SMPTEBars" → left out (1)']);
  });
});

describe('what an OpenTimelineIO file allows', () => {
  it('reads its own size, places, levels and titles again, and only when they make sense', () => {
    const own = (clipData: object) => ({ metadata: { cutroom: { clip: clipData } } });
    const text = { text: 'Now 20 % off', width: 0.8, style: { font: 'Anton', size: 120, fill: '#ffcc00' } };
    const good = read(around([clip('a', 0, 50, own({ fit: 'contain', opacity: 0.5, transform: { x: 0.25, scale: 1.5 } })), clip('b', 0, 50, own({ text }))], { metadata: { cutroom: { width: 1080, height: 1920 } } }));
    expect(good.sequences[0]).toMatchObject({ width: 1080, height: 1920 });
    expect(good.unsized).toEqual([]);
    const [a, b] = good.sequences[0]!.tracks[0]!.clips as [Clip, Clip];
    expect(a).toMatchObject({ kind: 'video', fit: 'contain', opacity: 0.5, transform: { x: 0.25, y: 0, scale: 1.5 } });
    expect(b).toMatchObject({ kind: 'text', text: { text: 'Now 20 % off', style: { font: 'Anton', size: 120 } } });
    const bad = read(around([clip('a', 0, 50, own({ opacity: 1e9, transform: { x: 'left' }, text: { text: 5 } })), clip('b', 0, 50, { metadata: 'none' })], { metadata: { cutroom: { width: -5, height: 1e9 } } }));
    expect(bad.sequences[0]!.tracks[0]!.clips.map((c) => [c.kind, c.opacity])).toEqual([['video', 1], ['video', 1]]);
    expect(bad.unsized).toHaveLength(1);
  });

  it('cuts a track to its own range', () => {
    const text = JSON.stringify({ OTIO_SCHEMA: 'Timeline.1', name: 'T', tracks: { OTIO_SCHEMA: 'Stack.1', children: [{ OTIO_SCHEMA: 'Track.1', kind: 'Video', source_range: range(10, 60), children: [clip('a', 100, 50), clip('b', 0, 50)] }] } });
    const [seq] = read(text).sequences as [Sequence];
    expect(places(seq, 'video')).toEqual([['video a 0-40', 'video b 40-60']]);
    expect(seq.tracks[0]!.clips[0]!.sourceIn).toBeCloseTo(110 / 25);
  });

  it('refuses what is broken or endless in plain words', () => {
    expect(() => read(RESOLVE_OTIO.slice(0, 3000))).toThrow('This file is damaged: it is no complete OpenTimelineIO file.');
    expect(() => read('{"a": 1}')).toThrow('This JSON file holds no timeline.');
    expect(() => read('{"OTIO_SCHEMA": "Timeline.1", "name": "empty"}')).toThrow('There is no timeline with clips in this file.');
    const deep = (levels: number): string => around(['here']).replace('"here"', () => `${'{"OTIO_SCHEMA":"Stack.1","children":['.repeat(levels)}${JSON.stringify(clip('a', 0, 10))}${']}'.repeat(levels)}`);
    expect(read(deep(3)).sequences).toHaveLength(4);
    for (const levels of [100, 3000, 100_000]) expect(() => read(deep(levels))).toThrow(/deeper in each other/);
    expect(() => read(`${'{"OTIO_SCHEMA":"Stack.1","children":['.repeat(200_000)}`)).toThrow(/damaged|deeper/);
  });

  it('does not lose its way in numbers and types that are none', () => {
    const odd = [clip('a', 'x', 10), clip('b', 0, -5), clip('c', 1e308, 10), clip('d', 0, 10, { effects: [{ OTIO_SCHEMA: 'LinearTimeWarp.1', time_scalar: 1e9 }, { OTIO_SCHEMA: 'LinearTimeWarp.1', time_scalar: 'fast' }, null, 4] }), clip('e', 0, 10, { source_range: range(0, 10, 0) }), { OTIO_SCHEMA: 'Clip.2', name: 5, media_references: 7 }, null, 3, 'x', [], clip('f', 0, 25)];
    const { sequences } = read(around(odd));
    for (const c of sequences[0]!.tracks.flatMap((t) => t.clips)) expect([c.start, c.duration].every(Number.isInteger) && Number.isFinite(c.sourceIn) && Number.isFinite(c.speed)).toBe(true);
    expect(sequences[0]!.tracks[0]!.clips.at(-1)!.name).toBe('f');
    const endless = read(around([clip('a', 0, 25), clip('none', 0, 0), clip('b', 0, 1e9), clip('c', 0, 25)]));
    expect(places(endless.sequences[0]!, 'video')).toEqual([['video a 0-25']]);
    expect(lostIn(endless)).toEqual(['A clip without any length → left out (1)', 'A clip that lies later than hour 100 → left out (2)']);
  });
});

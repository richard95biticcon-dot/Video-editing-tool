import { describe, expect, it } from 'vitest';
import { exactFps } from '../time';
import { clipEnd } from '../timeline';
import type { Clip, Sequence } from '../types';
import type { ForeignTimelines } from './foreign';
import { readTimelines } from './read';
import { PREMIERE, RESOLVE } from './samples';

const read = (text: string): ForeignTimelines => readTimelines('timeline.xml', text);
const lostIn = (found: ForeignTimelines): string[] => found.lost.map((l) => `${l.what} → ${l.now} (${l.count})`);
const places = (seq: Sequence, kind: 'video' | 'audio'): string[][] => seq.tracks.filter((t) => t.kind === kind).map((t) => t.clips.map((c) => `${c.kind} ${c.name} ${c.start}-${clipEnd(c)}`));
const clipOf = (seq: Sequence, track: number, clip: number): Clip => seq.tracks[track]!.clips[clip]!;

/** A timeline around some clips, at 25 pictures a second unless it says otherwise. */
const around = (video: string, audio = '', rate = '<rate><timebase>25</timebase><ntsc>FALSE</ntsc></rate>'): string => `<xmeml version="5"><sequence id="s"><name>S</name>${rate}<media><video><format><samplecharacteristics><width>1920</width><height>1080</height></samplecharacteristics></format>${video}</video><audio>${audio}</audio></media></sequence></xmeml>`;
const file = (id: string, more = ''): string => `<file id="${id}"><name>${id}.mov</name><rate><timebase>25</timebase><ntsc>FALSE</ntsc></rate><duration>1000</duration><media><video><samplecharacteristics><width>1920</width><height>1080</height></samplecharacteristics></video><audio><channelcount>2</channelcount></audio></media>${more}</file>`;
const item = (id: string, fields: string, more = ''): string => `<clipitem id="${id}"><name>${id}</name>${fields}${more}</clipitem>`;

describe('a timeline from Premiere', () => {
  const found = read(PREMIERE);
  const [seq] = found.sequences as [Sequence];
  const rate = exactFps(23.976);

  it('has its size, its rate, its part and its markers', () => {
    expect(found.sequences).toHaveLength(1);
    expect(seq).toMatchObject({ name: 'Launch & learn 16x9', width: 1920, height: 1080, fps: 23.976, inPoint: 24, outPoint: 216 });
    expect(seq.markers.map((m) => [m.at, m.duration, m.name])).toEqual([[60, 0, 'Quote: Best answer'], [120, 24, 'Offer starts']]);
  });

  it('puts both clips of a transition together where the cut is', () => {
    expect(places(seq, 'video')).toEqual([['video Interview one.mov 0-100', 'video Interview one.mov 100-240'], ['image Product.png 48-96', 'text Learn it in a day 120-192']]);
    const [a, b] = [clipOf(seq, 0, 0), clipOf(seq, 0, 1)];
    expect(a.sourceIn * rate).toBeCloseTo(240, 3);
    expect(b.sourceIn * rate).toBeCloseTo(1000, 3);
    expect(b.transitionIn).toMatchObject({ type: 'dissolve', duration: 20, align: 'center' });
    expect(a.transitionOut).toBeUndefined();
  });

  it('makes one sound of the two sides of a stereo recording, linked with its picture', () => {
    expect(places(seq, 'audio')).toEqual([['audio Interview one.mov 0-100', 'audio Interview one.mov 100-240'], ['audio Music bed.wav 0-240']]);
    const [, , voice, music] = seq.tracks;
    expect(voice!.clips[0]!.audio).toMatchObject({ volume: -6, channels: 'stereo', muted: false });
    expect(voice!.clips[0]!.linkId).toBe(clipOf(seq, 0, 0).linkId);
    expect(voice!.clips[1]!.linkId).toBe(clipOf(seq, 0, 1).linkId);
    expect(voice!.clips[0]!.linkId).not.toBe(voice!.clips[1]!.linkId);
    expect(clipOf(seq, 0, 0).audio.muted).toBe(true);
    expect(music!.muted).toBe(true);
    expect(music!.clips[0]!.audio).toMatchObject({ volume: -12, fadeOut: 24 });
    expect(music!.clips[0]!.sourceIn * rate).toBeCloseTo(48, 3);
  });

  it('reads place, size, turn, opacity and keyframes', () => {
    const photo = clipOf(seq, 1, 0);
    expect(photo.transform).toMatchObject({ rotation: 15, scale: 0.54 });
    expect(photo.transform.x).toBeCloseTo(0.25);
    expect(photo.transform.y).toBeCloseTo(-0.25);
    expect(photo.keyframes['transform.scale']).toEqual([{ t: 0, v: 0.54, ease: 'linear' }, { t: 24, v: 1.08, ease: 'inOut' }]);
    expect(photo.opacity).toBe(0.8);
    expect(clipOf(seq, 0, 0)).toMatchObject({ fit: 'none', transform: { scale: 0.5 } });
  });

  it('knows its files and says what is lost', () => {
    expect(found.media.map(({ name, path, kind, width, height, startsAt }) => ({ name, path, kind, width, height, startsAt }))).toEqual([
      { name: 'Interview one.mov', path: '/Volumes/Work Disk/Footage/Interview one.mov', kind: 'video', width: 3840, height: 2160, startsAt: 86400 / rate },
      { name: 'Product.png', path: '/Volumes/Work Disk/Stills/Product.png', kind: 'image', width: 1000, height: 1000, startsAt: 0 },
      { name: 'Music bed.wav', path: '/Volumes/Work Disk/Sound/Music bed.wav', kind: 'audio', width: undefined, height: undefined, startsAt: undefined },
    ]);
    expect(found.media[0]!.duration).toBeCloseTo(2400 / rate);
    expect(lostIn(found)).toEqual(['Effect "Lumetri Color" → left out (1)', 'How a title from Premiere looks → only its words came along, in a plain style (1)']);
    expect(found.lost[0]!.at).toEqual([{ name: 'Interview one.mov', second: 0 }]);
  });
});

describe('a timeline from Resolve', () => {
  const found = read(RESOLVE);
  const seq = found.sequences.find((s) => s.name.startsWith('Timeline 1'))!;
  const rate = exactFps(29.97);

  it('begins at zero, whatever its timecode', () => {
    expect(seq).toMatchObject({ fps: 29.97, inPoint: null, outPoint: null });
    expect(places(seq, 'video')).toEqual([['video A001_C001.mov 0-150', 'video A001_C001.mov 150-300', 'sequence Opener 330-390'], ['text Zwei Tage im Schnee 30-120']]);
  });

  it('counts the beginning of a clip in the clip as it plays', () => {
    const [fast, back] = [clipOf(seq, 0, 0), clipOf(seq, 0, 1)];
    expect(fast).toMatchObject({ speed: 2, reversed: false });
    expect(fast.sourceIn * rate).toBeCloseTo(200, 3);
    // 3000 pictures long: those from 500 to 650 of the turned clip are those from 2500 back to 2350.
    expect(back).toMatchObject({ speed: 1, reversed: true, blend: 'screen' });
    expect(back.sourceIn * rate).toBeCloseTo(2350, 3);
  });

  it('reads a crop, a file on another kind of disk and its timecode', () => {
    expect(clipOf(seq, 0, 0).crop).toEqual({ left: 0.1, top: 0, right: 0.25, bottom: 0 });
    expect(found.media[0]).toMatchObject({ name: 'A001_C001.mov', path: 'D:/Dreh München/A001_C001.mov' });
  });

  it('gives a nested timeline the sound that lies on a track of its own', () => {
    const opener = clipOf(seq, 0, 2);
    const inner = found.sequences.find((s) => s.id === opener.sequenceId)!;
    expect(found.inside).toEqual([inner.id]);
    expect(places(inner, 'video')).toEqual([['image Logo.png 0-90']]);
    expect(opener.audio).toMatchObject({ volume: -6.02, muted: false });
    expect(opener.sourceIn * rate).toBeCloseTo(15, 3);
    expect(places(seq, 'audio')).toEqual([['audio A001_C001.mov 0-150']]);
    // One clip stands for both channels here, although it only names the first.
    expect(seq.tracks[2]!.clips[0]!.audio.channels).toBe('stereo');
  });

  it('writes a title as text and names the generator that is left out', () => {
    const title = clipOf(seq, 1, 0);
    expect(title.text).toMatchObject({ text: 'Zwei Tage\nim Schnee', style: { font: 'Helvetica Neue', size: 72, weight: 700, align: 'left', fill: '#ffcc00' } });
    expect(title.transform).toMatchObject({ x: -0.2, y: 0.3 });
    expect(seq.tracks[1]!.locked).toBe(true);
    expect(lostIn(found)).toEqual(['Generator "SMPTE Bars" → left out (1)']);
  });
});

describe('what the format allows', () => {
  it('reads a curve of speeds, and a clip that turns round becomes two', () => {
    const graph = (keys: [number, number][]): string => `<filter><effect><effectid>timeremap</effectid><parameter><parameterid>graphdict</parameterid>${keys.map(([when, value]) => `<keyframe><when>${when}</when><value>${value}</value></keyframe>`).join('')}</parameter></effect></filter>`;
    // Normal speed for two seconds, then double for one.
    const faster = read(around(`<track>${item('a', '<start>0</start><end>75</end><in>25</in><out>100</out>', file('f') + graph([[0, 0], [75, 75], [100, 125]]))}</track>`)).sequences[0]!;
    const clip = clipOf(faster, 0, 0);
    expect(clip.sourceIn).toBeCloseTo(1);
    expect(clip.ramp?.map((p) => [Math.round(p.t * 1000) / 1000, Math.round(p.speed * 1000) / 1000])).toEqual([[0, 1], [0.667, 1], [0.667, 2], [1, 2]]);
    const turned = read(around(`<track>${item('b', '<start>0</start><end>50</end><in>0</in><out>50</out>', file('g') + graph([[0, 100], [25, 125], [50, 100]]))}</track>`));
    expect(places(turned.sequences[0]!, 'video')).toEqual([['video b 0-25', 'video b 25-50']]);
    expect(turned.sequences[0]!.tracks[0]!.clips.map((c) => [c.reversed, Math.round(c.sourceIn * 25)])).toEqual([[false, 100], [true, 100]]);
    expect(lostIn(turned)).toEqual(['A clip that changes direction → 2 clips, one for each direction (1)']);
  });

  it('takes more footage than there is time for as a speed when nothing else is said', () => {
    const { sequences } = read(around(`<track>${item('a', '<start>0</start><end>50</end><in>100</in><out>200</out>', file('f'))}</track>`));
    expect(clipOf(sequences[0]!, 0, 0)).toMatchObject({ speed: 2 });
    expect(clipOf(sequences[0]!, 0, 0).sourceIn).toBeCloseTo(4);
  });

  it('counts a clip at its own rate', () => {
    const at50 = '<rate><timebase>50</timebase><ntsc>FALSE</ntsc></rate>';
    const { sequences } = read(around(`<track>${item('a', `<start>10</start><end>60</end><in>100</in><out>200</out>${at50}`, file('f'))}</track>`));
    expect(places(sequences[0]!, 'video')).toEqual([['video a 10-60']]);
    expect(clipOf(sequences[0]!, 0, 0)).toMatchObject({ speed: 1, sourceIn: 2 });
  });

  it('reads the two ends of a clip at a transition, a fade from black and one to black', () => {
    const blend = (start: number, end: number, alignment: string): string => `<transitionitem><start>${start}</start><end>${end}</end><alignment>${alignment}</alignment><effect><name>Cross Dissolve</name></effect></transitionitem>`;
    const seq = read(around(`<track>${blend(0, 10, 'start-black')}${item('a', '<start>-1</start><end>-1</end><in>0</in><out>60</out>', file('f'))}${blend(40, 60, 'end')}${item('b', '<start>-1</start><end>-1</end><in>100</in><out>160</out>', file('f'))}${blend(90, 100, 'end-black')}</track>`)).sequences[0]!;
    expect(places(seq, 'video')).toEqual([['video a 0-60', 'video b 60-100']]);
    const [a, b] = [clipOf(seq, 0, 0), clipOf(seq, 0, 1)];
    expect(a.transitionIn).toMatchObject({ duration: 10, align: 'start' });
    expect(b.transitionIn).toMatchObject({ duration: 20, align: 'end' });
    expect(b.transitionOut).toMatchObject({ duration: 10, align: 'end' });
    expect(b.sourceIn * 25).toBeCloseTo(120);
  });

  it('keeps two microphones on the two sides of a recording apart', () => {
    const side = (id: string, channel: number): string => item(id, '<start>0</start><end>50</end><in>0</in><out>50</out>', `${file('f')}<sourcetrack><mediatype>audio</mediatype><trackindex>${channel}</trackindex></sourcetrack><filter><effect><effectid>audiopan</effectid><parameter><parameterid>pan</parameterid><value>0</value></parameter></effect></filter>`);
    const seq = read(around('', `<track>${side('a', 1)}</track><track>${side('b', 2)}</track>`)).sequences[0]!;
    expect(seq.tracks.map((t) => t.clips[0]!.audio.channels)).toEqual(['left', 'right']);
  });

  it('takes the same balance on both sides of a stereo sound for the balance of the whole', () => {
    const side = (id: string, channel: number, type: string, pan: number): string => `<clipitem id="${id}" premiereChannelType="${type}"><name>${id}</name><start>0</start><end>50</end><in>0</in><out>50</out>${file('a')}<sourcetrack><mediatype>audio</mediatype><trackindex>${channel}</trackindex></sourcetrack><filter><effect><effectid>audiopan</effectid><parameter><parameterid>pan</parameterid><value>${pan}</value></parameter></effect></filter></clipitem>`;
    const heard = (type: string, left: number, right: number) => read(around('', `<track>${side('l', 1, type, left)}</track><track>${side('r', 2, type, right)}</track>`)).sequences[0]!.tracks.map((t) => [t.clips[0]!.audio.channels, t.clips[0]!.audio.pan]);
    expect(heard('stereo', 0.4, 0.4)).toEqual([['stereo', 0.4]]);
    expect(heard('stereo', 1, 1)).toEqual([['stereo', 1]]);
    expect(heard('stereo', -1, 1)).toEqual([['stereo', 0]]);
    expect(heard('mono', 0, 0)).toEqual([['left', 0], ['right', 0]]);
  });

  it('gives way where clips lie over each other, and says so', () => {
    const found = read(around(`<track>${item('a', '<start>0</start><end>50</end><in>0</in><out>50</out>', file('f'))}${item('b', '<start>40</start><end>80</end><in>0</in><out>40</out>', file('f'))}${item('c', '<start>45</start><end>60</end><in>0</in><out>15</out>', file('f'))}</track>`));
    expect(places(found.sequences[0]!, 'video')).toEqual([['video a 0-50', 'video b 50-80']]);
    expect(lostIn(found)).toEqual(['A clip that lies under the one before it on the same track → begins where that one ends (1)', 'A clip that lies under the one before it on the same track → left out (1)']);
  });

  it('takes a timeline that lies in itself out of itself', () => {
    const own = '<xmeml><sequence id="s"><name>S</name><rate><timebase>25</timebase></rate><media><video><track><clipitem id="a"><start>0</start><end>10</end><in>0</in><out>10</out><sequence id="s"/></clipitem><clipitem id="b"><start>10</start><end>20</end><in>0</in><out>10</out><file id="f"><name>f.mov</name><pathurl>file:///f.mov</pathurl></file></clipitem></track></video></media></sequence></xmeml>';
    const found = read(own);
    expect(places(found.sequences[0]!, 'video')).toEqual([['video f.mov 10-20']]);
    expect(lostIn(found)).toEqual(['A timeline that lies in itself → left out (1)']);
  });

  it('refuses a file without a timeline in plain words', () => {
    expect(() => read('<xmeml version="5"/>')).toThrow('There is no timeline with clips in this file.');
    expect(() => read('<xmeml><clip><name>x</name></clip></xmeml>')).toThrow('There is no timeline with clips in this file.');
    expect(() => read('<html><body>hello</body></html>')).toThrow('"timeline.xml" holds no timeline that can be opened here.');
    expect(() => read(PREMIERE.slice(0, 9000))).toThrow(/This file is damaged/);
  });

  it('does not lose its way in numbers that are none', () => {
    const odd = (start: string, end: string): string => item('a', `<start>${start}</start><end>${end}</end><in>1e400</in><out>-7</out><duration>NaN</duration>`, file('f'));
    for (const [start, end] of [['1e308', '1e309'], ['-5', '99999999999999999999'], ['x', 'y'], ['3.7', '9.2'], ['Infinity', '-Infinity']] as const) {
      try {
        for (const seq of read(around(`<track>${odd(start, end)}</track>`)).sequences) for (const clip of seq.tracks.flatMap((t) => t.clips)) {
          expect([clip.start, clip.duration].every((n) => Number.isInteger(n) && n >= 0)).toBe(true);
          expect(Number.isFinite(clip.sourceIn)).toBe(true);
        }
      } catch (error) {
        expect((error as Error).name).toBe('CommandError');
      }
    }
  });
});

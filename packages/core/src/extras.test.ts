import { describe, expect, it } from 'vitest';
import { runCommand } from './commands';
import { makeAsset, makeProject } from './defaults';
import { describeLibrary, describeSequence, describeSpoken } from './describe';
import { decodePeaks, encodePeaks } from './peaks';
import { subtitleCues } from './subtitleLines';
import { parseSubtitles, toSrt, toVtt } from './subtitles';
import { parseTimecode, secondsToFrames, slowestTrue, timecode, framesToSeconds, floorFrame } from './time';
import { writeTimeline } from './timelines/write';
import type { Project, Transcripts } from './index';

const transcripts: Transcripts = { ast_talk: { assetId: 'ast_talk', language: 'en', provider: 'test', words: [{ text: 'Hello', start: 0.5, end: 0.9 }, { text: 'there.', start: 0.9, end: 1.3 }, { text: 'Second', start: 2.4, end: 2.8 }, { text: 'thought.', start: 2.8, end: 3.3 }] } };

function sample(): Project {
  let project = makeProject('Test & co', 'edit');
  project = { ...project, assets: { ast_talk: makeAsset({ id: 'ast_talk', kind: 'video', name: 'talk <1>.mp4', duration: 20, width: 1920, height: 1080, fps: 30, hasAudio: true, tags: ['founder'] }) } };
  const run = (name: string, input: unknown) => { project = runCommand(project, name, input, { transcripts }).project; };
  run('add_clip', { assetId: 'ast_talk', from: 0, to: 4 });
  run('add_captions', { preset: 'punch' });
  run('add_text', { text: 'Big *claim*', at: 0 });
  return project;
}

describe('time', () => {
  it('round-trips every frame at fractional rates', () => {
    for (const fps of [23.976, 24, 25, 29.97, 30, 59.94, 60]) {
      for (let f = 0; f < 5000; f += 7) {
        expect(secondsToFrames(framesToSeconds(f, fps), fps)).toBe(f);
        expect(floorFrame(framesToSeconds(f, fps), fps)).toBe(f);
      }
    }
  });
  it('reads timecode the way editors type it', () => {
    expect(parseTimecode('1:12:04', 30)).toBe((60 + 12) * 30 + 4);
    expect(parseTimecode('4.5s', 30)).toBe(135);
    expect(parseTimecode('+15', 30, 100)).toBe(115);
    expect(parseTimecode('-1:00', 30, 100)).toBe(70);
    expect(parseTimecode('soon', 30)).toBeNull();
    expect(timecode(108_004, 30)).toBe('01:00:00:04');
  });
  it('knows how slow a film can go before a picture has to stand still', () => {
    expect([[240, 30], [120, 24], [60, 30], [59.94, 29.97]].map(([film, fps]) => slowestTrue(film!, fps!))).toEqual([0.125, 0.2, 0.5, expect.closeTo(0.5)]);
    expect([[30, 30], [30, 29.97], [24, 30], [0, 30]].map(([film, fps]) => slowestTrue(film!, fps!))).toEqual([1, 1, 1, 1]);
  });
});

describe('what the AI reads', () => {
  it('names every clip, its time, and nothing that is still at its default', () => {
    const project = sample();
    const text = describeSequence(project, Object.values(project.sequences)[0]!);
    expect(text).toContain('9:16 1080x1920 30fps length 4s');
    expect(text).toMatch(/clp_\w+ \[0-4\] video ast_talk "talk <1>.mp4" src 0-4\n/);
    expect(text).toContain('"Big *claim*"');
    expect(text).toContain('style punch');
    expect(describeLibrary(project, { query: 'founder' })).toContain('ast_talk');
    expect(describeLibrary({ ...project, assets: { ast_surf: makeAsset({ id: 'ast_surf', kind: 'video', name: 'surf.mov', duration: 4, fps: 240 }) } })).toContain('4s, 240fps, so it can be slowed down');
    const trip = { ...project, assets: { ...project.assets, ast_late: makeAsset({ id: 'ast_late', name: 'dinner.mp4', kind: 'video', createdAt: 1, filmedAt: '2026-12-12T20:40:10' }), ast_early: makeAsset({ id: 'ast_early', name: 'harbour.mp4', kind: 'video', createdAt: 2, filmedAt: '2026-12-12T08:05:00' }) } };
    expect(describeLibrary(trip, { order: 'filmed' }).match(/ast_\w+/g)!.slice(0, 2)).toEqual(['ast_early', 'ast_late']);
    expect(describeLibrary(trip, { query: 'dinner' })).toContain('filmed 2026-12-12 20:40');
    expect(describeSpoken(project, Object.values(project.sequences)[0]!, transcripts, { wordNumbers: true })).toContain('w0-1: 0:Hello 1:there.');
  });
});

describe('hand-off files', () => {
  it('writes subtitles other tools can read back', () => {
    const project = sample();
    const cues = subtitleCues(project, Object.values(project.sequences)[0]!, transcripts);
    expect(cues.length).toBeGreaterThan(1);
    const back = parseSubtitles(toSrt(cues));
    expect(back.map((c) => c.text)).toEqual(cues.map((c) => c.text));
    back.forEach((c, i) => expect(c.start).toBeCloseTo(cues[i]!.start, 2));
    expect(parseSubtitles(toVtt(cues))).toHaveLength(cues.length);
  });
  it('writes well-formed Premiere/Resolve XML and admits what it leaves out', () => {
    const project = sample();
    const { text: xml, lost } = writeTimeline('xmeml', project, Object.values(project.sequences)[0]!, (a) => `file://localhost/media/${encodeURIComponent(a.name)}`);
    expect(xml).toMatch(/<in>0<\/in>\s*<out>120<\/out>/);
    expect(xml).toContain('talk &lt;1&gt;.mp4');
    // The picture, and each side of its sound.
    expect(xml.match(/<clipitem /g)).toHaveLength(3);
    // Every tag that opens must close.
    const stack: string[] = [];
    for (const [, close, tag, selfClose] of xml.replace(/<\?.*?\?>|<!.*?>/g, '').matchAll(/<(\/?)([a-z]\w*)[^>]*?(\/?)>/gi)) {
      if (selfClose) continue;
      if (close) expect(stack.pop()).toBe(tag);
      else stack.push(tag!);
    }
    expect(stack).toEqual([]);
    expect(lost.join()).toContain('captions');
  });
  it('stores waveforms compactly', () => {
    const peaks = { sampleRate: 48000, bucket: 480, data: new Uint8Array([0, 10, 255]) };
    expect(decodePeaks(encodePeaks(peaks))).toEqual(peaks);
  });
});

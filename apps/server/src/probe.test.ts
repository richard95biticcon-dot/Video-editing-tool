import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { probe } from './probe';
import { sniff } from './sniff';
import { beep, make, numbered, oriented, passthrough, readsDrawings, tempDir, testFfmpeg, turned } from './testing';

const dir = tempDir('probe');
const at = (name: string) => join(dir, name);
const write = (name: string, content: string | Buffer) => {
  writeFileSync(at(name), content);
  return at(name);
};

/** What an import does first: a look at the bytes, then ffprobe. */
async function look(path: string) {
  const found = await sniff(path);
  return found.type === 'still' || found.type === 'media' ? probe(testFfmpeg, path, found.type === 'still' ? found : undefined) : found;
}
const refusal = (path: string) => look(path).then(() => 'accepted', (error: { code: string; message: string; hint?: string }) => `${error.code}: ${error.message} ${error.hint ?? ''}`);

let h264: string;
beforeAll(() => {
  h264 = make(at('plain.mp4'), ...numbered(30), ...beep(0, 1), '-c:v', 'libx264', '-c:a', 'aac');
});

describe('video', () => {
  it('knows size, rate and length, and what a browser can play', async () => {
    expect(await look(h264)).toMatchObject({ kind: 'video', ext: 'mp4', mime: 'video/mp4', fps: 30, playable: true, ownClock: true, audioCodec: 'aac', video: { codec: 'h264', width: 160, height: 120, mayBeClear: false, hdr: null } });
    expect((await look(h264) as { duration: number }).duration).toBeCloseTo(1, 2);
    expect(await look(make(at('29.mp4'), ...numbered(30, 30_000 / 1001), '-c:v', 'libx264'))).toMatchObject({ fps: 29.97, audio: [] });
    expect(await look(make(at('vp9.webm'), ...numbered(10), '-c:v', 'libvpx-vp9'))).toMatchObject({ ext: 'webm', mime: 'video/webm', playable: true });
  });

  it('goes by what is inside, never by the name', async () => {
    expect(await look(make(at('really-a-song.mp4'), ...beep(0, 1), '-f', 'mp3'))).toMatchObject({ kind: 'audio', ext: 'mp3', mime: 'audio/mpeg' });
    expect(await look(make(at('film.jpg'), ...numbered(10), '-c:v', 'libx264', '-f', 'mp4'))).toMatchObject({ kind: 'video', ext: 'mp4' });
  });

  it('reads the size the way it is shown', async () => {
    expect(await look(turned(h264, at('turned.mp4')))).toMatchObject({ video: { width: 120, height: 160 }, playable: true });
    expect(await look(make(at('wide.mp4'), ...numbered(5), '-vf', 'setsar=4/3', '-c:v', 'libx264'))).toMatchObject({ video: { width: 213, height: 120, squarePixels: false }, playable: false });
  });

  it.each([
    ['hevc.mp4', ['-c:v', 'libx265', '-x265-params', 'log-level=none', '-pix_fmt', 'yuv420p10le'], { codec: 'hevc' }],
    ['prores.mov', ['-c:v', 'prores_ks', '-profile:v', '2'], { codec: 'prores' }],
    ['ten.mp4', ['-c:v', 'libx264', '-pix_fmt', 'yuv420p10le'], { codec: 'h264' }],
    ['fields.ts', ['-c:v', 'mpeg2video', '-flags', '+ilme+ildct', '-vf', 'setfield=tff,interlace'], { codec: 'mpeg2video', interlaced: true }],
    ['pq.mp4', ['-c:v', 'libx264', '-pix_fmt', 'yuv420p10le', '-color_primaries', 'bt2020', '-color_trc', 'smpte2084', '-colorspace', 'bt2020nc'], { hdr: 'pq' }],
    ['hlg.mp4', ['-c:v', 'libx264', '-pix_fmt', 'yuv420p10le', '-color_primaries', 'bt2020', '-color_trc', 'arib-std-b67', '-colorspace', 'bt2020nc'], { hdr: 'hlg' }],
    ['clear.webm', ['-c:v', 'libvpx-vp9', '-vf', 'format=yuva420p'], { mayBeClear: true, decoder: 'libvpx-vp9' }],
  ])('asks for a copy of %s, which browsers cannot play as it is', async (name, args, video) => {
    expect(await look(make(at(name), ...numbered(10), ...args))).toMatchObject({ kind: 'video', playable: false, video });
  });

  it('counts the packets when a browser recording carries no length', async () => {
    const path = at('recording.webm');
    make(path, ...numbered(45), '-c:v', 'libvpx', '-deadline', 'realtime', '-f', 'webm', '-live', '1');
    expect((await look(path) as { duration: number }).duration).toBeCloseTo(1.5, 1);
    expect(await look(path)).toMatchObject({ live: true, fps: 30, playable: false });
  });

  it('measures the rate of a recording whose pictures come when they like', async () => {
    // Twenty in a second, but every sixth is missing, and nothing changed for a while.
    const path = make(at('rare.webm'), ...numbered(60, 20), '-vf', "select='mod(n\\,6)*not(between(n\\,20\\,40))'", ...passthrough(), '-c:v', 'libvpx', '-deadline', 'realtime', '-f', 'webm', '-live', '1');
    expect(await look(path)).toMatchObject({ fps: 20 });
  });

  it('reads what the clock of a camera or a recorder said', async () => {
    const wall = async (name: string, ...args: string[]) => (await look(make(at(name), ...args)) as { startsAt?: number }).startsAt;
    expect(await wall('clock.mov', ...numbered(10, 25), '-timecode', '10:00:05:10', '-c:v', 'libx264')).toBeCloseTo(36005.4, 3);
    // An hour of drop frame is an hour of the clock.
    expect(await wall('drop.mov', ...numbered(10, 30_000 / 1001), '-timecode', '01:00:00;00', '-c:v', 'libx264')).toBeCloseTo(3600, 1);
    expect(await wall('recorder.wav', ...beep(0, 1), '-ar', '48000', '-write_bext', '1', '-metadata', 'time_reference=172800000')).toBe(3600);
    expect(await wall('none.mp4', ...numbered(10), '-c:v', 'libx264')).toBeUndefined();
  });

  it('does not take the mark for transparency for transparency', async () => {
    const mark = ['-metadata:s:v:0', 'alpha_mode=1', '-c:v', 'libvpx', '-deadline', 'realtime'];
    expect(await look(make(at('marked.webm'), ...numbered(10), ...mark))).toMatchObject({ playable: true, video: { mayBeClear: false } });
    expect(await look(make(at('seen.webm'), ...numbered(10), '-vf', 'format=yuva420p', '-auto-alt-ref', '0', ...mark))).toMatchObject({ playable: false, video: { mayBeClear: true } });
  });

  it('takes the size a shared window had for the longest time', async () => {
    const part = (size: string, frames: number) => readFileSync(make(at(`${size}.h264`), ...numbered(frames, 30, size), '-c:v', 'libx264', '-g', '10', '-bf', '0'));
    write('window.h264', Buffer.concat([part('160x120', 20), part('200x100', 50)]));
    const path = make(at('window.mkv'), '-i', at('window.h264'), '-c', 'copy', '-f', 'matroska', '-live', '1');
    expect(await look(path)).toMatchObject({ live: true, video: { width: 200, height: 100, resized: true } });
  });

  it('finds the average rate of a video with an uneven one', async () => {
    const path = make(at('uneven.mp4'), ...numbered(60), '-vf', "select='not(mod(n\\,3))+lt(mod(n\\,10)\\,5)'", ...passthrough(), '-c:v', 'libx264', '-bf', '0');
    const { fps, duration } = (await look(path)) as { fps: number; duration: number };
    // 40 of 60 frames, the last of them at 1.9 seconds.
    expect(fps).toBeCloseTo(40 / (1.9 + 1 / 30), 1);
    expect(duration).toBeCloseTo(1.9 + 1 / 30, 2);
  });
});

describe('sound', () => {
  it('keeps the cover of a song apart from a real picture', async () => {
    const cover = make(at('cover.jpg'), ...numbered(1), '-frames:v', '1');
    const song = make(at('song.mp3'), ...beep(0, 1), '-i', cover, '-map', '0', '-map', '1', '-c:v', 'copy', '-disposition:v', 'attached_pic', '-id3v2_version', '3');
    expect(await look(song)).toMatchObject({ kind: 'audio', ext: 'mp3', cover: 1, video: null, fps: 0, playable: true });
  });

  it('takes two mono tracks as two microphones, and a second language as a spare', async () => {
    const two = (language: string) => [...numbered(10), ...beep(0, 1), ...beep(0.5, 1), '-map', '0', '-map', '1', '-map', '2', '-ac', '1', '-metadata:s:a:0', 'language=eng', '-metadata:s:a:1', `language=${language}`, '-c:v', 'libx264', '-c:a', 'pcm_s16le'];
    expect(await look(make(at('two.mov'), ...two('eng')))).toMatchObject({ audio: [{ index: 1 }, { index: 2 }], channels: 2 });
    expect(await look(make(at('dub.mov'), ...two('deu')))).toMatchObject({ audio: [{ index: 1 }], channels: 1 });
  });
});

describe('pictures', () => {
  it('reads the size after turning by the EXIF note', async () => {
    const jpeg = make(at('flat.jpg'), ...numbered(1), '-frames:v', '1');
    expect(await look(jpeg)).toMatchObject({ kind: 'image', ext: 'jpg', mime: 'image/jpeg', duration: 0, playable: true, video: { width: 160, height: 120 } });
    expect(await look(oriented(jpeg, at('6.jpg'), 6))).toMatchObject({ video: { width: 120, height: 160 } });
    expect(await look(oriented(jpeg, at('3.jpg'), 3))).toMatchObject({ video: { width: 160, height: 120 } });
  });

  it('takes an animated GIF as a video, and one with a single frame as a picture', async () => {
    expect(await look(make(at('moving.gif'), ...numbered(10, 10)))).toMatchObject({ kind: 'video', ext: 'gif', fps: 10 });
    expect(await look(make(at('still.gif'), ...numbered(1), '-frames:v', '1'))).toMatchObject({ kind: 'image', ext: 'gif', playable: true });
  });

  it.runIf(readsDrawings)('reads drawings', async () => {
    expect(await look(write('logo.svg', '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100" width="300" height="100"><rect width="150" height="100" fill="red"/></svg>'))).toMatchObject({ kind: 'image', ext: 'svg', mime: 'image/svg+xml', playable: false, video: { width: 300, height: 100 } });
    expect(await look(write('bare.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0,0 420,120"><rect width="150" height="100" fill="red"/></svg>'))).toMatchObject({ video: { width: 1000, height: 286 } });
    expect(await look(write('odd.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 0 x"><rect width="150" height="100" fill="red"/></svg>'))).toMatchObject({ video: { width: 100, height: 100 } });
  });
});

describe('looks, fonts and subtitles', () => {
  it('knows them by their content', async () => {
    const colours = Array.from({ length: 8 }, (_, i) => `${i & 1} ${(i >> 1) & 1} ${(i >> 2) & 1}`).join('\n');
    expect(await look(write('warm.txt', `TITLE "Warm"\nLUT_3D_SIZE 2\n${colours}\n`))).toEqual({ type: 'lut' });
    expect(await look(write('talk.srt', '1\n00:00:01,000 --> 00:00:02,500\nHello there\n\n2\n00:00:03,000 --> 00:00:04,000\nAgain\n'))).toMatchObject({ type: 'subtitles', cues: [{ start: 1, end: 2.5, text: 'Hello there' }, { start: 3, end: 4 }] });
    expect(await look(write('font', Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(60)])))).toMatchObject({ type: 'font', ext: 'woff2' });
    expect(await refusal(write('cut.cube', `LUT_3D_SIZE 2\n${colours.slice(0, 20)}`))).toMatch(/damaged or incomplete.*8 colours but has 4/);
  });
});

describe('refuses, and says why', () => {
  it.each<[name: string, content: string | Buffer, reason: RegExp]>([
    ['empty.mp4', '', /empty/],
    ['noise.mp4', Buffer.from(Array.from({ length: 50_000 }, (_, i) => (i * 7919 + (i >> 3)) % 251)), /unsupported/],
    ['paper.pdf', '%PDF-1.7 ...', /PDF.*PNG or JPEG/],
    ['photos.zip', 'PK\x03\x04....', /ZIP archive.*Unpack/],
    ['launch.prproj', Buffer.from('\x1f\x8b\x08\0....', 'latin1'), /editing project.*Final Cut Pro XML/],
    ['sound.aaf', Buffer.from('\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1', 'latin1'), /AAF.*OpenTimelineIO/],
    ['page.mp4', '<!doctype html><html><body>Sign in</body></html>', /web page/],
    ['notes.txt', 'Remember the milk', /text file/],
    ['raw.cr2', Buffer.from('II*\0\x10\0\0\0CR\x02\0', 'latin1'), /RAW photo/],
  ])('%s', async (name, content, reason) => {
    expect(await refusal(write(name, content))).toMatch(reason);
  });

  it('a video that was not copied completely', async () => {
    // The table of contents of this file is at its end, so the first half alone is worth nothing.
    expect(await refusal(write('half.mp4', readFileSync(h264).subarray(0, 4000)))).toMatch(/unsupported|ffmpeg/);
  });

  it('playlists, which would make ffmpeg open other files', async () => {
    mkdirSync(at('secret'), { recursive: true });
    const secret = make(at('secret/film.mp4'), ...numbered(5), '-c:v', 'libx264');
    const lists = {
      'concat.mp4': `ffconcat version 1.0\nfile '${secret}'\n`,
      'spaces.mp4': `\n\n  ffconcat version 1.0\nfile '${secret}'\n`,
      'hls.mp4': `#EXTM3U\n#EXTINF:1,\n${secret}\n`,
      'dash.mp4': `<?xml version="1.0"?>\n<MPD><BaseURL>${secret}</BaseURL></MPD>`,
      'stream.sdp': 'v=0\no=- 0 0 IN IP4 127.0.0.1\ns=x\nm=video 5004 RTP/AVP 96\n',
    };
    for (const [name, content] of Object.entries(lists)) expect(await refusal(write(name, content)), name).toMatch(/playlist/);
    // Even when one gets past the first look, ffmpeg itself is not allowed to read such formats.
    for (const name of ['concat.mp4', 'hls.mp4', 'dash.mp4']) await expect(probe(testFfmpeg, at(name))).rejects.toThrow();
  });
});

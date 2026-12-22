import { makeTransition, sourceTimeAt, type Asset, type Clip, type Sequence, type Track } from '@cutroom/core';
import { measureLoudness } from '../src/audio/loudness';
import { renderMix } from '../src/audio/render';
import { encodeWav } from '../src/audio/wav';
import { assert, near, test } from './harness';
import { audioTrack, clip, crackle, edit, inDb, manifest, media, mediaUrl, network, pitch, RATE, rms, soundAsset, videoAsset, videoTrack } from './playback-kit';

const tone = soundAsset('tone.wav', 12);
const chirp = soundAsset('chirp.wav', 20);
const voice = soundAsset('voice.wav', 14, { loudness: -17.3 });
const music = soundAsset('music.wav', 40, { loudness: -18.4 });
const oneEar = soundAsset('one-ear.wav', 6);
const all = [tone, chirp, voice, music, oneEar];

async function mix(tracks: Track[], frames: number, { from = 0, fps = 30, master = false, ...more }: Partial<Sequence> & { from?: number; master?: boolean } = {}): Promise<{ left: Float32Array; right: Float32Array }> {
  const { project, seq } = edit(all, tracks, { fps, ...more });
  const buffer = await renderMix({ project, sequenceId: seq.id, mediaUrl, from, to: from + frames, master });
  return { left: buffer.getChannelData(0), right: buffer.getChannelData(1) };
}

const loud = (c: Clip, audio: Partial<Clip['audio']>): Clip => ({ ...c, audio: { ...c.audio, ...audio } });
const TONE = inDb(0.25 / Math.SQRT2);

test('a clip plays its samples unchanged, and volume, pan and mute do what they say', async () => {
  const file = new Int16Array(await (await fetch(media('music.wav'))).arrayBuffer(), 44);
  const plain = await mix([audioTrack([clip(music, 10, 60, { sourceIn: 2 })])], 90);
  let worst = 0;
  for (let i = 200; i < 95_000; i++) worst = Math.max(worst, Math.abs(plain.left[16_000 + i]! - file[(96_000 + i) * 2]! / 32768), Math.abs(plain.right[16_000 + i]! - file[(96_000 + i) * 2 + 1]! / 32768));
  near(worst, 0, 1e-6, 'difference from the file');
  near(rms(plain.left, 0, 0.33), 0, 0, 'before the clip');
  near(rms(plain.left, 2.34, 3), 0, 0, 'after the clip');

  const quiet = await mix([audioTrack([loud(clip(tone, 0, 60), { volume: -6 })], { volume: -4 })], 60, { masterVolume: -2 });
  near(inDb(rms(quiet.left, 0.5, 1.5)), TONE - 12, 0.02, 'clip, track and master volume');
  const right = await mix([audioTrack([loud(clip(tone, 0, 60), { pan: 1 })])], 60);
  near(rms(right.left, 0.5, 1.5), 0, 1e-6, 'left ear when panned right');
  near(inDb(rms(right.right, 0.5, 1.5)), TONE + 3, 0.05, 'right ear when panned right');
  const half = await mix([audioTrack([clip(tone, 0, 60)], { pan: -0.5 })], 60);
  near(inDb(Math.hypot(rms(half.left, 0.5, 1.5), rms(half.right, 0.5, 1.5))), TONE + 3, 0.05, 'power stays the same half way');
  assert(half.left[30_000 + 27]! !== half.right[30_000 + 27]!, 'pan of a track');
  const silent = await mix([audioTrack([loud(clip(tone, 0, 30), { muted: true }), loud(clip(tone, 30, 30), { volume: -60 })])], 60);
  near(rms(silent.left, 0, 2), 0, 0, 'muted and turned all the way down');
});

test('one channel can play in both ears, or both mixed', async () => {
  const [left, right] = [inDb(0.25 / Math.SQRT2), inDb(0.1 / Math.SQRT2)];
  const ears = async (channels: Clip['audio']['channels']) => {
    const { left: l, right: r } = await mix([audioTrack([loud(clip(oneEar, 0, 60), { channels })])], 60);
    return { l: inDb(rms(l, 0.5, 1.5)), r: inDb(rms(r, 0.5, 1.5)), pl: pitch(l, 0.5, 1.5), pr: pitch(r, 0.5, 1.5) };
  };
  const as = await ears('stereo');
  near(as.l, left, 0.02, 'left ear as recorded');
  near(as.r, right, 0.02, 'right ear as recorded');
  const fromLeft = await ears('left');
  near(fromLeft.l, left, 0.02, 'left in the left ear');
  near(fromLeft.r, left, 0.02, 'left in the right ear');
  near(fromLeft.pr, 440, 0.5, 'pitch in the right ear');
  const fromRight = await ears('right');
  near(fromRight.l, right, 0.02, 'right in the left ear');
  near(fromRight.pl, 1000, 0.5, 'pitch in the left ear');
  const mono = await ears('mono');
  const both = inDb(Math.hypot(0.125, 0.05) / Math.SQRT2);
  near(mono.l, both, 0.02, 'both mixed, left ear');
  near(mono.r, both, 0.02, 'both mixed, right ear');
  // A project from before the setting existed.
  const old = clip(oneEar, 0, 60);
  delete (old.audio as Partial<Clip['audio']>).channels;
  const { left: l } = await mix([audioTrack([old])], 60);
  near(inDb(rms(l, 0.5, 1.5)), left, 0.02, 'without the setting');
});

test('keyframes and fades shape the level', async () => {
  const keyed = clip(tone, 0, 90, { keyframes: { 'audio.volume': [{ t: 0, v: -20, ease: 'linear' }, { t: 60, v: 0, ease: 'linear' }], 'audio.pan': [{ t: 60, v: 0, ease: 'hold' }, { t: 75, v: 1, ease: 'linear' }] } });
  const { left, right } = await mix([audioTrack([keyed])], 90);
  near(inDb(rms(left, 0.99, 1.01)), TONE - 10, 0.3, 'half way through the ramp');
  near(inDb(rms(left, 2.1, 2.4)), TONE, 0.05, 'at the end of the ramp');
  near(rms(left, 2.6, 2.9), 0, 1e-6, 'after panning right');
  near(inDb(rms(right, 2.6, 2.9)), TONE + 3, 0.05, 'the other ear');
  const faded = await mix([audioTrack([loud(clip(tone, 0, 90), { fadeIn: 30, fadeOut: 30 })])], 90);
  near(inDb(rms(faded.left, 0.49, 0.51)), TONE - 3, 0.2, 'middle of the fade in');
  near(inDb(rms(faded.left, 2.49, 2.51)), TONE - 3, 0.2, 'middle of the fade out');
  near(rms(faded.left, 2.999, 3), 0, 1e-3, 'end of the fade out');
});

/** Seconds of source heard at a moment, told by the pitch of the chirp. */
const chirpTime = (samples: Float32Array, at: number, speed = 1) => (pitch(samples, at - 0.02, at + 0.02) / speed - 300) / 100;

test('speed, ramps and reverse play the right part of the source', async () => {
  const cases: [string, Partial<Clip>][] = [
    ['1x', {}], ['0.5x', { speed: 0.5 }], ['2x', { speed: 2 }], ['reverse', { reversed: true }], ['reverse 1.5x', { speed: 1.5, reversed: true }],
    ['ramp', { ramp: [{ t: 0, speed: 0.5 }, { t: 0.5, speed: 3 }, { t: 1, speed: 1 }] }],
  ];
  for (const [name, fields] of cases) {
    for (const preservePitch of [true, false]) {
      const c = clip(chirp, 0, 120, { sourceIn: 3, preservePitch, ...fields });
      const { left } = await mix([audioTrack([c])], 120);
      for (const at of [0.3, 1.1, 2.05, 2.9, 3.7]) {
        const wanted = sourceTimeAt(c, at * 30 - 0.5, 30);
        const speed = Math.abs(sourceTimeAt(c, at * 30, 30) - sourceTimeAt(c, at * 30 - 1, 30)) * 30;
        // A grain may sit 15 ms off its place. Reversed sound at normal speed keeps its pitch either way.
        near(chirpTime(left, at, preservePitch ? 1 : speed), wanted, preservePitch ? 0.02 : 0.012, `${name}${preservePitch ? ' with pitch kept' : ''} at ${at} s`);
      }
    }
  }
});

test('pitch stays put at another speed, or moves with it', async () => {
  for (const speed of [0.5, 0.8, 1.25, 1.5, 2, 4]) {
    const kept = await mix([audioTrack([clip(tone, 0, 60, { speed })])], 60);
    near(pitch(kept.left, 0.3, 1.7), 440, 1.5, `pitch kept at ${speed}x`);
    near(inDb(rms(kept.left, 0.3, 1.7)), TONE, 0.6, `level at ${speed}x`);
    const tape = await mix([audioTrack([clip(tone, 0, 60, { speed, preservePitch: false })])], 60);
    near(pitch(tape.left, 0.3, 1.7), 440 * speed, 0.5, `like a tape at ${speed}x`);
    near(inDb(rms(tape.left, 0.3, 1.7)), TONE, 0.05, `tape level at ${speed}x`);
  }
  const frozen = await mix([audioTrack([clip(tone, 0, 60, { speed: 0 })])], 60);
  near(rms(frozen.left, 0, 2), 0, 0, 'a freeze frame');
});

test('cuts do not click, and a cut through one take cannot be heard', async () => {
  // Each clip starts the tone at another point of its wave, the worst case for a hard cut.
  const clips = Array.from({ length: 12 }, (_, i) => clip(tone, i * 10, 10, { sourceIn: 1 + i * 0.3337, speed: i % 3 === 2 ? 1.5 : 1 }));
  clips.push(clip(tone, 130, 20, { sourceIn: 0.0171 }));
  const cut = await mix([audioTrack(clips)], 160);
  const worst = Math.max(...clips.flatMap((c) => [c.start / 30, (c.start + c.duration) / 30]).map((t) => crackle(cut.left, t - 0.02, t + 0.02)));
  const hard = Float32Array.from({ length: 4800 }, (_, i) => 0.25 * Math.sin((2 * Math.PI * 440 * i) / RATE + (i < 2400 ? 0 : 2)));
  assert(inDb(worst) < inDb(crackle(hard, 0.01, 0.09)) - 45, `crackle at cuts is ${inDb(worst).toFixed(1)} dB, a hard cut makes ${inDb(crackle(hard, 0.01, 0.09)).toFixed(1)} dB`);

  const whole = await mix([audioTrack([clip(music, 0, 90, { sourceIn: 1 })])], 90);
  const split = await mix([audioTrack([clip(music, 0, 31, { sourceIn: 1 }), clip(music, 31, 59, { sourceIn: 1 + 31 / 30 })])], 90);
  let difference = 0;
  for (let i = 0; i < whole.left.length; i++) difference = Math.max(difference, Math.abs(whole.left[i]! - split.left[i]!));
  near(difference, 0, 1e-5, 'difference made by a cut through one take');
});

test('a transition blends the sound along with the picture', async () => {
  const b = clip(oneEar, 60, 60, { sourceIn: 2, transitionIn: makeTransition('dissolve', 30) });
  const { left } = await mix([audioTrack([clip(chirp, 0, 60, { sourceIn: 1 }), loud(b, { channels: 'right' })])], 120);
  assert(rms(left, 1.4, 1.45) > 0.2, 'only the first clip before the blend');
  near(inDb(rms(left, 2.6, 3)), inDb(0.1 / Math.SQRT2), 0.05, 'only the second clip after it');
  near(rms(left, 1.98, 2.02) ** 2, (0.4 ** 2 + 0.1 ** 2) / 4, 0.006, 'half the power of each in the middle');
});

test('music makes way for speech before it starts, and comes back after it', async () => {
  const talking = audioTrack([clip(voice, 0, 420)], { role: 'voice' });
  const ducked = await mix([talking, audioTrack([clip(music, 0, 420)], { role: 'music' })], 420);
  const alone = await mix([talking], 420);
  const free = await mix([audioTrack([clip(music, 0, 420)], { role: 'music' })], 420);
  const level = (from: number, to: number) => {
    const [a, b] = [Math.round(from * RATE), Math.round(to * RATE)];
    const only = ducked.left.slice(a, b).map((x, i) => x - alone.left[a + i]!);
    return inDb(rms(only, 0, to - from)) - inDb(rms(free.left, from, to));
  };
  for (const [from, to] of manifest.talk) near(level(from, to), -14, 0.1, `music during speech at ${from} s`);
  near(level(5.52, 5.78), -14, 0.1, 'a short breath');
  near(level(2.7, 3.8), 0, 0.1, 'a long pause');
  near(level(7.8, 9.8), 0, 0.1, 'after a sentence');
  near(level(9.99, 10), -13.6, 0.4, 'just before the first word');
  near(level(9.91, 9.94), -7, 1.5, 'on the way down');
  assert(level(12.3, 12.4) > -13 && level(12.3, 12.4) < -4, 'on the way back up');
  // The same music from another place, so preview and export agree wherever they start.
  const { project, seq } = edit(all, [talking, audioTrack([clip(music, 0, 420)], { role: 'music' })]);
  const late = await renderMix({ project, sequenceId: seq.id, mediaUrl, from: 125, to: 200, master: false });
  let difference = 0;
  for (let i = 0; i < 48_000; i++) difference = Math.max(difference, Math.abs(late.getChannelData(0)[i]! - ducked.left[200_000 + i]!));
  near(difference, 0, 1e-4, 'difference when starting later');
});

test('solo, mute and hidden tracks', async () => {
  const [a, b] = [clip(tone, 0, 30), clip(oneEar, 0, 30)];
  const level = async (tracks: Track[]) => inDb(rms((await mix(tracks, 30)).right, 0.2, 0.8));
  const second = inDb(0.1 / Math.SQRT2);
  near(await level([audioTrack([a], { muted: true }), audioTrack([b])]), second, 0.02, 'muted track');
  near(await level([audioTrack([a]), audioTrack([b], { solo: true })]), second, 0.02, 'solo track');
  const film = clip(videoAsset('n30.mp4', { hasAudio: true, id: tone.id }), 0, 30);
  near(await level([videoTrack([film]), audioTrack([b], { solo: true })]), second, 0.02, 'solo silences the film sound');
  near(await level([videoTrack([film], { hidden: true })]), TONE, 0.02, 'a hidden picture is still heard');
});

test('loudness and true peak agree with ffmpeg', async () => {
  const context = new OfflineAudioContext(2, 1, RATE);
  for (const [name, wanted] of Object.entries(manifest.loudness)) {
    const got = measureLoudness(await context.decodeAudioData(await (await fetch(media(name))).arrayBuffer()));
    near(got.integrated, wanted.integrated, 0.1, `${name} loudness`);
    near(got.truePeak, wanted.truePeak, 0.3, `${name} true peak`);
  }
});

test('an export lands on its target loudness with safe peaks', async () => {
  const { project, seq } = edit(all, [audioTrack([loud(clip(voice, 0, 420), { volume: -12 })], { role: 'voice' }), audioTrack([clip(music, 0, 420)], { role: 'music' })]);
  for (const target of [-14, -23, -9]) {
    const ready = { ...project, sequences: { [seq.id]: { ...seq, loudness: target } } };
    const got = measureLoudness(await renderMix({ project: ready, sequenceId: seq.id, mediaUrl, from: 0, to: 420 }));
    // -9 is louder than this mix can get without being squashed.
    near(got.integrated, target, target === -9 ? 1 : 0.2, `target ${target}`);
    assert(got.truePeak <= -1, `true peak at target ${target} is ${got.truePeak.toFixed(2)}`);
  }
  const empty = measureLoudness(await renderMix({ project, sequenceId: seq.id, mediaUrl, from: 500, to: 560 }));
  assert(empty.integrated === -Infinity, 'silence stays silent');
});

test('a long recording is read in small pieces, only where it is needed', async () => {
  const long = soundAsset('long.wav', 180);
  const { project, seq } = edit([long], [audioTrack([clip(long, 0, 60, { sourceIn: 100 }), clip(long, 60, 60, { sourceIn: 20 })])]);
  network.requests.length = 0;
  await renderMix({ project, sequenceId: seq.id, mediaUrl, from: 0, to: 120 });
  const bytes = network.requests.map(({ range }) => /bytes=(\d+)-(\d+)/.exec(range ?? '')!).reduce((sum, [, from, to]) => sum + Number(to) - Number(from) + 1, 0);
  console.log(`::       ${network.requests.length} requests, ${(bytes / 1e6).toFixed(1)} of 34.6 MB`);
  assert(network.requests.every(({ range }) => range), 'every request asks for a range');
  assert(bytes < 6e6, `${bytes} bytes for four seconds of sound`);
});

test('sound that cannot be read stops an export with the name of the file', async () => {
  const why = async (asset: Asset): Promise<string> => {
    const { project, seq } = edit([tone, asset], [audioTrack([clip(tone, 0, 30), clip(asset, 30, 30)])]);
    return renderMix({ project, sequenceId: seq.id, mediaUrl, from: 0, to: 60 }).then(() => 'no error', (e: Error) => e.message);
  };
  const seen = [await why(soundAsset('gone.wav', 5)), await why(soundAsset('not-a-video.mp4', 5)), await why(soundAsset('later.wav', 5, { files: {}, status: 'processing' }))];
  for (const text of seen) console.log(`::       ${text}`);
  assert(seen.every((text) => /^".+" cannot be used: .+\.$/.test(text)), 'every message names the file');
  const stop = new AbortController();
  const { project, seq } = edit([music], [audioTrack([clip(music, 0, 900)])]);
  const job = renderMix({ project, sequenceId: seq.id, mediaUrl, from: 0, to: 900, signal: stop.signal }).then(() => null, (e: DOMException) => e);
  stop.abort();
  assert((await job)?.name === 'AbortError', 'can be stopped');
});

test('a WAV file holds the samples', async () => {
  const { project, seq } = edit(all, [audioTrack([clip(music, 0, 30)])]);
  const buffer = await renderMix({ project, sequenceId: seq.id, mediaUrl, from: 0, to: 30, master: false });
  for (const bits of [16, 24] as const) {
    const back = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(encodeWav(buffer, bits).buffer);
    let worst = 0;
    for (let i = 0; i < buffer.length; i++) worst = Math.max(worst, Math.abs(back.getChannelData(1)[i]! - buffer.getChannelData(1)[i]!));
    near(worst, 0, bits === 16 ? 5e-5 : 2e-7, `${bits} bits`);
  }
  const other = await renderMix({ project, sequenceId: seq.id, mediaUrl, from: 0, to: 30, master: false, sampleRate: 44_100 });
  near(other.length, 44_100, 0, 'length at 44.1 kHz');
});

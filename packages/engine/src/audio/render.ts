/** Mixes a range of a sequence to memory, faster than it plays and without the speakers. */
import type { Project, Sequence, SoundGroup } from '@cutroom/core';
import type { MixOptions } from '../contract';
import { breathe } from '../media/breathe';
import { levelling, type Levelling, master } from './loudness';
import { Mixer } from './mixer';
import { RATE, SoundLibrary, stereo, type Sound, type Stereo } from './sound';
import { Resampled } from './stretch';
import { frameToSample, QUANTUM } from './voice';

/** Samples mixed between two looks at whether to stop. */
const PORTION = 32 * QUANTUM;
/** Fetching goes on this far ahead of the mix. */
const AHEAD = 6 * RATE;
/** Loading again this often means the pieces of one moment do not fit into memory together. */
const PATIENCE = 20;

/** Waits until everything between two samples can be read. */
export async function loaded(sound: Sound, from: number, to: number): Promise<void> {
  for (let tries = 0; ; tries++) {
    const job = sound.load(from, to);
    if (!job) return;
    if (tries === PATIENCE) throw new Error('Too many sounds play at the same time to mix them. Mute some of the clips or put part of them into a nested sequence.');
    await job;
  }
}

/** The sound of a sequence between two frames. Throws, naming the media, when a sound cannot be read. */
export async function renderMix(options: MixOptions): Promise<AudioBuffer> {
  const { project, sequenceId, sampleRate = RATE, only, master: finish = true } = options;
  const seq = project.sequences[sequenceId];
  if (!seq) throw new Error('This sequence is no longer in the project. Open another one and export that.');
  // One part of the mix is levelled exactly as the whole is, so that all parts together are the whole again.
  const level = only && finish ? await levelOf(options, seq) : null;
  const mix = await mixed(options, seq, only);
  if (level) level(mix, 0, mix.left.length);
  else if (finish) master(mix, RATE, seq.loudness, options.ceiling);
  return toBuffer(mix, sampleRate);
}

/** Kept as long as the project does not change, because the other parts are usually asked for next. */
const levels = new WeakMap<Project, Map<string, Levelling>>();

async function levelOf(options: MixOptions, seq: Sequence): Promise<Levelling> {
  const known = levels.get(options.project) ?? new Map<string, Levelling>();
  levels.set(options.project, known);
  const key = [options.sequenceId, options.from, options.to, options.ceiling].join();
  const level = known.get(key) ?? levelling(await mixed(options, seq), RATE, seq.loudness, options.ceiling);
  known.set(key, level);
  return level;
}

async function mixed({ project, sequenceId, mediaUrl, from, to, signal }: MixOptions, { fps }: Sequence, only?: SoundGroup): Promise<Stereo> {
  signal?.throwIfAborted();
  const mixer = new Mixer(new SoundLibrary({ mediaUrl, strict: true }), [], only);
  mixer.update(project, sequenceId);
  const first = frameToSample(from, fps);
  const length = Math.max(1, frameToSample(to, fps) - first);
  const mix = stereo(length);
  for (let at = 0; at < length; at += PORTION) {
    const count = Math.min(PORTION, length - at);
    mixer.load(first + at + PORTION, first + at + AHEAD)?.catch(() => {});
    await loaded(mixer, first + at, first + at + count);
    await breathe();
    signal?.throwIfAborted();
    // Between two portions the cache may have made room for other files.
    await loaded(mixer, first + at, first + at + count);
    mixer.read(first + at, count, { left: mix.left.subarray(at), right: mix.right.subarray(at) });
  }
  return mix;
}

function toBuffer(mix: Stereo, sampleRate: number): AudioBuffer {
  const { length } = mix.left;
  if (sampleRate !== RATE) {
    const source: Sound = {
      load: () => null,
      read: (from, count, out) => {
        for (const side of ['left', 'right'] as const) for (let i = 0; i < count; i++) out[side][i] = mix[side][from + i] ?? 0;
      },
    };
    const out = stereo(Math.round((length * sampleRate) / RATE));
    const converter = new Resampled(source, (i) => (i * RATE) / sampleRate);
    for (let at = 0; at < out.left.length; at += QUANTUM) converter.read(at, Math.min(QUANTUM, out.left.length - at), { left: out.left.subarray(at), right: out.right.subarray(at) });
    mix = out;
  }
  const buffer = new AudioBuffer({ length: mix.left.length, numberOfChannels: 2, sampleRate });
  buffer.copyToChannel(mix.left as Float32Array<ArrayBuffer>, 0);
  buffer.copyToChannel(mix.right as Float32Array<ArrayBuffer>, 1);
  return buffer;
}

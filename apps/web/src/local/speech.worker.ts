/** Writes down what is said in a recording, with a time for every word. */
import type { TranscriptWord } from '@cutroom/core';
import { ALL_FORMATS, AudioSampleSink, Input, UrlSource } from 'mediabunny';
import wasmLoader from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { Refusal, serve, type Tell } from './calls';
import type { WhisperSize } from './index';
import { MODEL_CACHE } from './models';
import { cutAt, isSilent, LONGEST_PIECE, onTime, RATE, remark, together, wordsOf, type Heard, type Listener } from './speech';

const MB = 1024 * 1024;

/** The graphics card is many times faster. A program that only pretends to be one is slower than the processor. */
async function hasCard(): Promise<boolean> {
  type Card = { info?: { architecture?: string; isFallbackAdapter?: boolean } };
  const card = await (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<Card | null> } }).gpu?.requestAdapter().catch(() => null);
  return !!card && !card.info?.isFallbackAdapter && card.info?.architecture !== 'swiftshader';
}

/** `onCard` says whether the graphics card may be used, `instead` what a person can do when the model cannot be fetched. */
async function whisper(size: WhisperSize, onCard: boolean, tell: Tell, instead = 'connect a transcription service under Settings'): Promise<Listener> {
  const card = onCard && (await hasCard());
  const { env, pipeline, Tensor } = await import('@huggingface/transformers');
  env.cacheKey = MODEL_CACHE;
  env.allowLocalModels = false;
  env.useWasmCache = false;
  // Without this the library fetches its engine from a public server. Ours comes with the app.
  const here = (path: string) => new URL(path, location.href).href;
  env.backends.onnx.wasm!.wasmPaths = { mjs: here(wasmLoader), wasm: here(wasm) };
  const parts = new Map<string, [number, number]>();
  const listen = await pipeline('automatic-speech-recognition', `onnx-community/whisper-${size}_timestamped`, {
    ...(card ? { device: 'webgpu' as const, dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' } as const } : { device: 'wasm' as const, dtype: 'q8' as const }),
    progress_callback: (event) => {
      if (event.status !== 'progress') return;
      parts.set(event.file, [event.loaded, event.total]);
      const [loaded, total] = [...parts.values()].reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
      // Files that are already here are reported as complete at once.
      const waiting = loaded < total;
      tell.progress(waiting ? loaded / total : null, waiting ? `Downloading the model for transcribing, only once: ${Math.round(loaded / MB)} of ${Math.round(total / MB)} MB` : 'Getting the model ready');
    },
  }).catch((error: Error) => {
    throw /failed to fetch|networkerror|load failed|(to|load|locate) file/i.test(error.message)
      ? new Refusal('The model for transcribing could not be downloaded from huggingface.co.', `Check the internet connection and try again, or ${instead}. The model is only needed once, after that this works offline.`, 'offline')
      : error;
  });

  const inside = listen.model as unknown as { _extract_token_timestamps: (said: unknown, heads: unknown, frames: unknown, precision: unknown, given?: number) => { data: Float32Array } };
  const timesOf = inside._extract_token_timestamps.bind(listen.model);
  inside._extract_token_timestamps = (said, heads, frames, precision, given = 0) => {
    const times = timesOf(said, heads, frames, precision, given);
    onTime(times.data, given);
    return times;
  };

  const { model, processor } = listen;
  const { lang_to_id: ids = {}, decoder_start_token_id: start } = model.generation_config as unknown as { lang_to_id?: Record<string, number>; decoder_start_token_id: number };
  /** The library has no language detection and would take everything for English, so the model is asked for its first word: the language. */
  const language = async (samples: Float32Array): Promise<string> => {
    const inputs = (await processor!(samples)) as object;
    const answer = (await model.generate({ ...inputs, decoder_input_ids: new Tensor('int64', [BigInt(start)], [1, 1]), max_new_tokens: 1 } as never)) as InstanceType<typeof Tensor>;
    const last = Number((answer.data as BigInt64Array).at(-1));
    const found = Object.entries(ids).find(([, id]) => id === last);
    if (card && !found) throw new Error('The model did not answer with a language.');
    return found?.[0].replace(/[<|>]/g, '') ?? 'en';
  };
  const words = async (samples: Float32Array, spoken: string): Promise<Heard['words']> => {
    const { chunks = [] } = (await listen(samples, { language: spoken, task: 'transcribe', return_timestamps: 'word' })) as { chunks?: Heard['words'] };
    // A card that calculates wrongly answers with the first entry of the vocabulary, over and over.
    if (card && /^[!\s]{4,}$/.test(chunks.map(({ text }) => text).join(''))) throw new Error('The model heard nothing but exclamation marks.');
    return chunks;
  };
  return { language, knows: (code) => `<|${code}|>` in ids, words };
}

/** The sound as one channel with the rate the model expects, in stretches as they come from the file. */
async function* soundOf(url: string): AsyncGenerator<{ samples: Float32Array; end: number; total: number }> {
  const input = new Input({ source: new UrlSource(url), formats: ALL_FORMATS });
  const track = await input.getPrimaryAudioTrack().catch(() => null);
  if (!track || !(await track.canDecode())) throw new Refusal('The sound of this file could not be read.', 'Wait until it is prepared, or import it again.');
  const total = await track.computeDuration();
  let position = 0;
  let sum = 0;
  let count = 0;
  for await (const sample of new AudioSampleSink(track).samples()) {
    const { numberOfFrames: frames, numberOfChannels: channels, sampleRate } = sample;
    const planes = Array.from({ length: channels }, (_, planeIndex) => {
      const plane = new Float32Array(frames);
      sample.copyTo(plane, { planeIndex, format: 'f32-planar' });
      return plane;
    });
    sample.close();
    const out: number[] = [];
    const step = RATE / sampleRate;
    for (let i = 0; i < frames; i++) {
      for (const plane of planes) sum += plane[i]! / channels;
      count++;
      position += step;
      if (position < 1) continue;
      position -= 1;
      out.push(sum / count);
      sum = 0;
      count = 0;
    }
    yield { samples: Float32Array.from(out), end: sample.timestamp + frames / sampleRate, total };
  }
}

/** Goes through a recording piece by piece. */
export async function transcribe(url: string, listener: Listener, language: string | undefined, tell: Tell): Promise<{ language: string; words: TranscriptWord[] }> {
  const pieces: TranscriptWord[][] = [];
  let spoken = language;
  let waiting = new Float32Array(LONGEST_PIECE * RATE);
  let held = 0;
  let start = 0;
  const take = async (length: number, total: number) => {
    const samples = waiting.slice(0, length);
    if (!isSilent(samples)) {
      spoken ??= await listener.language(samples);
      pieces.push(wordsOf({ start, samples, words: await listener.words(samples, spoken) }));
    }
    waiting.copyWithin(0, length, held);
    held -= length;
    start += length / RATE;
    tell.progress(Math.min(1, start / total), 'Transcribing');
  };
  let total = 1;
  for await (const sound of soundOf(url)) {
    ({ total } = sound);
    let { samples } = sound;
    while (samples.length) {
      const room = Math.min(samples.length, waiting.length - held);
      waiting.set(samples.subarray(0, room), held);
      held += room;
      samples = samples.subarray(room);
      if (held === waiting.length) await take(cutAt(waiting), total);
    }
  }
  while (held > RATE / 10) await take(held, total);
  return { language: spoken ?? 'en', words: together(pieces) };
}

/** Kept between the short things that somebody says to the app, one after the other. */
let ready: Promise<Listener> | null = null;
const prepared = (onCard: boolean, tell: Tell): Promise<Listener> => (ready ??= whisper('base', onCard, tell, 'type it').catch((error: unknown) => {
  ready = null;
  throw error;
}));

const jobs = {
  transcribe: async (tell: Tell, onCard: boolean, url: string, size: WhisperSize, language: string | undefined) => transcribe(url, await whisper(size, onCard, tell), language, tell),
  prepare: async (tell: Tell, onCard: boolean): Promise<void> => void (await prepared(onCard, tell)),
  /** `reads` are the languages of the person, the first one first. */
  hear: async (tell: Tell, onCard: boolean, samples: Float32Array, reads: string[]) => remark(samples, await prepared(onCard, tell), reads),
};

export type SpeechJobs = typeof jobs;

serve(jobs);

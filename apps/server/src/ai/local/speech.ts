/** The computer's own voice, as a stand-in until a real voiceover is made. */
import { rm, writeFile } from 'node:fs/promises';
import type { TranscriptWord } from '@cutroom/core';
import { ServerError } from '../../contracts';
import { fromUs, type Ffmpeg } from '../../ffmpeg';
import { estimateWords, spokenText } from '../words';
import { findSpeaker, voiceFor } from './speakers';
import { db } from './synth';
import { RATE, WavWriter, quietParts, readSamples } from './wav';

/** Curly quotes and long dashes are read out loud, or swallowed with the word beside them, by the simpler voices. */
const plain = (script: string): string =>
  spokenText(script).replace(/[‘’]/g, "'").replace(/[“”„]/g, '"').replace(/\s*[–—]\s*/g, ', ').replace(/…/g, '...');

export interface Spoken {
  words: TranscriptWord[];
  seconds: number;
}

export interface SpeakOptions {
  speed: number;
  /** One of those that are installed here. Left out, or when there is none like it: one that knows the language. */
  voice?: string;
  /** A code such as "de". Left out, it is told from the script. */
  language?: string;
  /** Names files that are removed again. */
  temp(ext: string): string;
  signal: AbortSignal;
}

/** Speaks `script` into the wav file `out`. */
export async function speakLocally(ffmpeg: Ffmpeg, script: string, out: string, { speed, temp, signal, ...wish }: SpeakOptions): Promise<Spoken> {
  const speaker = await findSpeaker(ffmpeg);
  if (!speaker) throw new ServerError('unsupported', 'This computer has no voice of its own that Cutroom can use.', 'Install the program “espeak-ng”, or connect a voice service in Settings.', 422);
  const textFile = temp('txt');
  const raw = temp(speaker.ext);
  try {
    await writeFile(textFile, plain(script));
    await speaker.speak(textFile, raw, signal, voiceFor(spokenText(script), await speaker.voices(), speaker.own, wish));
    const sound = await readSamples(ffmpeg, [...fromUs(raw), '-af', `atempo=${speed.toFixed(3)}`], RATE, signal);
    const peak = sound.reduce((most, x) => Math.max(most, Math.abs(x)), 0);
    if (!peak) throw new ServerError('unsupported', 'The computer’s own voice said nothing.', 'It may not know this language. Connect a voice service in Settings.', 422);
    const gain = db(-3) / peak;
    const loud = sound.map((x) => x * gain);
    const writer = await WavWriter.create(out);
    try {
      await writer.write(loud, loud);
    } finally {
      await writer.close();
    }
    const seconds = sound.length / RATE;
    return { seconds, words: estimateWords(script, seconds, quietParts(sound, RATE)) };
  } finally {
    await rm(textFile, { force: true });
    await rm(raw, { force: true });
  }
}

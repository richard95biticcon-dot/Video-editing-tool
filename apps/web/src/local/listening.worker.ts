/** Compares the sound of recordings, to find out whether they are of the same event and how they lie on each other, and the voices in one of them. */
import { decodePeaks, matchRecordings, tellApart, VoiceEar, type Match, type Recording, type ToldApart, type TranscriptWord } from '@cutroom/core';
import { ALL_FORMATS, AudioSampleSink, Input, UrlSource } from 'mediabunny';
import { Refusal, serve, type Tell } from './calls';
import { soundOf } from './sound';

/** What is read of a recording: its waveform as a whole, and the sound itself only where the two may fit. */
export interface Listened {
  name: string;
  audio: string;
  peaks: string;
}

async function open({ name, audio, peaks }: Listened): Promise<Recording> {
  const missing = () => new Refusal(`The sound of "${name}" could not be read.`, 'Wait until it is prepared, or import it again.');
  const waveform = await fetch(peaks);
  const track = await new Input({ source: new UrlSource(audio), formats: ALL_FORMATS }).getPrimaryAudioTrack().catch(() => null);
  if (!waveform.ok || !track || !(await track.canDecode())) throw missing();
  const rate = track.sampleRate;
  const sink = new AudioSampleSink(track);
  const read = async (from: number, seconds: number): Promise<Float32Array> => {
    const out = new Float32Array(Math.round(seconds * rate));
    for await (const sample of sink.samples(from, from + seconds)) {
      const place = Math.round((sample.timestamp - from) * rate);
      for (let planeIndex = 0; planeIndex < sample.numberOfChannels; planeIndex++) {
        const plane = new Float32Array(sample.numberOfFrames);
        sample.copyTo(plane, { planeIndex, format: 'f32-planar' });
        for (let i = Math.max(0, -place); i < plane.length && place + i < out.length; i++) out[place + i]! += plane[i]! / sample.numberOfChannels;
      }
      sample.close();
    }
    return out;
  };
  return { peaks: decodePeaks(new Uint8Array(await waveform.arrayBuffer())), rate, read };
}

const opened = new Map<string, Promise<Recording>>();
const recording = (file: Listened): Promise<Recording> => {
  const known = opened.get(file.audio) ?? open(file);
  opened.set(file.audio, known);
  return known;
};

const jobs = {
  /** How the second recording lies on the first, or null when that cannot be said. */
  async match(_: Tell, a: Listened, b: Listened): Promise<Match | null> {
    return matchRecordings(await recording(a), await recording(b));
  },
  /** Which voice says each of these words. `people` is how many speak, if somebody knows. */
  async voices({ progress }: Tell, url: string, words: Pick<TranscriptWord, 'text' | 'start' | 'end'>[], people: number | undefined): Promise<ToldApart | null> {
    const ear = new VoiceEar();
    let told = -1;
    for await (const { samples, end, total } of soundOf(url)) {
      ear.hear(samples);
      const share = Math.min(1, end / total);
      if (share - told < 0.01) continue;
      told = share;
      progress(share * 0.9, 'Listening to the voices');
    }
    progress(null, 'Telling the voices apart');
    return tellApart(ear, words, people);
  },
};

export type ListeningJobs = typeof jobs;

serve(jobs);

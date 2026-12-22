/** Compares the sound of recordings, to find out whether they are of the same event and how they lie on each other. */
import { decodePeaks, matchRecordings, type Match, type Recording } from '@cutroom/core';
import { ALL_FORMATS, AudioSampleSink, Input, UrlSource } from 'mediabunny';
import { Refusal, serve, type Tell } from './calls';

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
};

export type ListeningJobs = typeof jobs;

serve(jobs);

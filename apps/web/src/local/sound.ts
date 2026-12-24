/** Reads what is heard in a file, for models and for everything else that listens to speech. */
import { ALL_FORMATS, AudioSampleSink, Input, UrlSource } from 'mediabunny';
import { Refusal } from './calls';
import { RATE } from './speech';

/** The sound of a file as one channel, 16,000 samples a second, in stretches as they come. */
export async function* soundOf(url: string): AsyncGenerator<{ samples: Float32Array; end: number; total: number }> {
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

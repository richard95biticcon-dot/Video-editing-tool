import { expect, test } from 'vitest';
import { encodeWav, readWavHeader } from './wav';

const sound = (channels: number, length: number): AudioBuffer => {
  const data = Array.from({ length: channels }, (_, c) => Float32Array.from({ length }, (_, i) => (i ? (c + 1) / 8 : 0)));
  return { numberOfChannels: channels, length, sampleRate: 48_000, getChannelData: (c: number) => data[c]! } as unknown as AudioBuffer;
};

test('reads back what it wrote', () => {
  const bytes = encodeWav(sound(2, 1000));
  expect(readWavHeader(bytes, bytes.length)).toEqual({ channels: 2, sampleRate: 48_000, start: 44, length: 1000 });
  expect(new Int16Array(bytes.buffer, 44)[0]).toBe(0);
  expect(new Int16Array(bytes.buffer, 44)[2]! / 32768).toBeCloseTo(1 / 8, 3);
  expect(encodeWav(sound(1, 10), 24).length).toBe(44 + 30);
});

test('skips other chunks and believes the file size over a wrong length', () => {
  const plain = encodeWav(sound(2, 100));
  const info = new Uint8Array([...'LIST'].map((c) => c.charCodeAt(0)).concat([3, 0, 0, 0, 1, 2, 3, 0]));
  const bytes = new Uint8Array([...plain.subarray(0, 36), ...info, ...plain.subarray(36)]);
  expect(readWavHeader(bytes, bytes.length)).toMatchObject({ start: 44 + info.length, length: 100 });
  new DataView(plain.buffer).setUint32(40, 0xffffffff, true);
  expect(readWavHeader(plain, plain.length)?.length).toBe(100);
  expect(readWavHeader(plain, plain.length - 40)?.length).toBe(90);
});

test('anything else is not a sound it can read', () => {
  expect(readWavHeader(new Uint8Array(20), 20)).toBeNull();
  expect(readWavHeader(new TextEncoder().encode('This is a text file and certainly not a sound file.'), 51)).toBeNull();
  expect(readWavHeader(encodeWav(sound(2, 10), 24), 104)).toBeNull();
});

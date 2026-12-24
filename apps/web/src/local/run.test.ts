import { expect, it, vi } from 'vitest';
import { ApiFailure } from '../lib/api';
import { fastest } from './run';

const silent = { progress: () => {} };
const broken = new ApiFailure('browser', 'Transcribing stopped because of an error in this browser: the card is gone', 'Reload the page and try again.', 0);

it('leaves what a person has to do something about to that person', async () => {
  const offline = new ApiFailure('offline', 'The speech model could not be downloaded.', 'Check the internet connection.', 0);
  const ask = vi.fn(async () => Promise.reject(offline));
  await expect(fastest('speech', silent, ask)).rejects.toBe(offline);
  const stopped = new DOMException('Stopped', 'AbortError');
  await expect(fastest('speech', silent, async () => Promise.reject(stopped))).rejects.toBe(stopped);
  expect(ask.mock.calls).toEqual([[true]]);
});

it('asks again without the graphics card when that broke, and does not go back to it', async () => {
  const said: (string | undefined)[] = [];
  const ask = vi.fn(async (onCard: boolean) => (onCard ? Promise.reject(broken) : 'And so my fellow Americans'));
  expect(await fastest('speech', { progress: (_, message) => said.push(message) }, ask)).toBe('And so my fellow Americans');
  expect(said).toEqual(['That did not work here. Trying another way, which takes longer']);
  expect(await fastest('speech', silent, ask)).toBe('And so my fellow Americans');
  expect(ask.mock.calls).toEqual([[true], [false], [false]]);
  expect(await fastest('faces', silent, async (onCard) => onCard)).toBe(true);
});

it('says so when it does not work without the card either', async () => {
  await expect(fastest('people', silent, async () => Promise.reject(broken))).rejects.toBe(broken);
});

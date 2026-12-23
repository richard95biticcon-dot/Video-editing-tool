import type { Job } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import type { Item } from '../ai/agent/chat';
import { copilotNews, endedSince, newsOf, priceNews } from './news';

const job = (id: string, fields: Partial<Job> = {}): Job => ({ id, projectId: 'p', kind: 'generate', title: id, status: 'done', progress: 1, createdAt: 0, updatedAt: 60_000, ...fields });
const list = (...jobs: Job[]) => Object.fromEntries(jobs.map((j) => [j.id, j]));

it('sees what ended, and not what was over before, was cancelled or is short work on the side', () => {
  const before = list(job('a', { status: 'running' }), job('b'), job('c', { status: 'running' }), job('d', { kind: 'import', status: 'running' }), job('e', { status: 'queued' }));
  const now = [job('a'), job('b'), job('c', { status: 'cancelled' }), job('d', { kind: 'import' }), job('e', { status: 'failed' }), job('new')];
  expect(endedSince(before, now).map((j) => j.id)).toEqual(['a', 'e']);
});
it('counts an export once, although the server has an entry of its own for it', () => {
  const now = [job('here_1', { kind: 'export' }), job('job_1', { kind: 'export' })];
  expect(endedSince(list(...now.map((j) => ({ ...j, status: 'running' as const }))), now).map((j) => j.id)).toEqual(['here_1']);
});
it('waits for what was started together with it and then says it once', () => {
  const pictures = [job('Pan'), job('Egg')];
  expect(newsOf(pictures, [...pictures, job('Lid', { status: 'running' })], 'Halden')).toEqual({ tell: [], wait: pictures });
  const all = [...pictures, job('Lid')];
  expect(newsOf(all, all, 'Halden')).toEqual({ tell: [{ kind: 'generate', title: '3 files are ready.', body: 'Pan, Egg, Lid', tag: 'Pan' }], wait: [] });
});
it('names the thing once it is done, and not what was done to it', () => {
  const [pan, egg, talk] = [job('a', { title: 'Making "Pan"' }), job('b', { title: 'Making "Egg"' }), job('c', { kind: 'transcribe', title: 'Transcribing "talk.mp4"', createdAt: 20_000, updatedAt: 90_000 })];
  expect(newsOf([pan!], [pan!], 'Halden').tell[0]!.title).toBe('"Pan" is ready.');
  expect(newsOf([pan!, egg!], [], 'Halden').tell[0]!.body).toBe('"Pan", "Egg"');
  expect(newsOf([talk!], [], 'Halden').tell[0]!.title).toBe('The transcript of "talk.mp4" is ready.');
  expect(newsOf([{ ...pan!, status: 'failed' }], [], 'Halden').tell[0]!.title).toBe('Making "Pan" did not finish.');
  const [call, song] = ['call.mp3', 'song "Two" apart.mp3'].map((name) => job(name, { kind: 'split', title: `Taking "${name}" apart` }));
  expect(newsOf([call!], [], 'Halden').tell[0]!.title).toBe('The parts of "call.mp3" are ready.');
  expect(newsOf([call!, song!], [], 'Halden').tell).toMatchObject([{ title: '2 recordings are ready.', body: '"call.mp3", "song "Two" apart.mp3"' }]);
});
it('does not wait for other work, or for something that was started later', () => {
  const film = job('here_1', { kind: 'export', title: 'Launch film.mp4' });
  const others = [job('Pan', { status: 'running' }), job('here_2', { kind: 'export', status: 'running', createdAt: 20_000 })];
  expect(newsOf([film], [film, ...others], 'Halden')).toEqual({ tell: [{ kind: 'export', title: 'Launch film.mp4 is ready.', body: 'Halden', tag: 'here_1' }], wait: [] });
});
it('tells a failure at once, with what to do about it', () => {
  const bad = job('Pan', { status: 'failed', error: { code: 'vendor', message: 'The service is busy.', hint: 'Try again in a minute.' } });
  expect(newsOf([bad], [bad, job('Egg', { status: 'running' })], 'Halden').tell).toEqual([{ kind: 'generate', title: 'Pan did not finish.', body: 'The service is busy. Try again in a minute.', tag: 'Pan' }]);
});
it('says nothing about work that took a moment', () => {
  expect(newsOf([job('Pan', { updatedAt: 3000 })], [], 'Halden')).toEqual({ tell: [], wait: [] });
});

describe('assistants', () => {
  const text = (words: string): Item => ({ id: 1, type: 'text', text: words });
  const price: Item = { id: 2, type: 'price', title: 'Three voiceovers', lines: [{ name: 'Voiceover', usd: 0.04, explain: '' }, { name: 'Voiceover', usd: 0.05, explain: '' }], answer: 'open' };
  const busy = (...items: Item[]) => ({ items, busy: true });
  const idle = (...items: Item[]) => ({ items, busy: false });

  it('says once that somebody has to answer', () => {
    expect(copilotNews(busy(), busy(price), 0)).toMatchObject({ title: 'The copilot waits for your answer.', body: 'Three voiceovers. It costs 9¢.' });
    expect(copilotNews(busy(price), busy(price, text('…')), 0)).toBeNull();
    expect(copilotNews(busy(price), busy({ ...price, answer: 'yes' }), 0)).toBeNull();
    expect(priceNews('Claude Code', 'A shot of the pan', [{ usd: null }]).body).toBe('A shot of the pan. The vendor does not say what it costs.');
  });

  it('says that the copilot is done, unless that took only a moment', () => {
    const end = idle(text('**Done.** The hook comes first now.\nAnything else?'));
    expect(copilotNews(busy(), end, 30_000)).toMatchObject({ title: 'The copilot is done.', body: 'Done. The hook comes first now.' });
    expect(copilotNews(busy(), end, 2000)).toBeNull();
    expect(copilotNews(busy(), idle({ id: 3, type: 'trouble', code: 'x', message: 'No connection.', hint: 'Try again.' }), 30_000)).toMatchObject({ title: 'The copilot could not go on.', body: 'No connection. Try again.' });
    expect(copilotNews(busy(), idle({ id: 4, type: 'pause' }), 90_000)?.title).toBe('The copilot waits for your go.');
  });
});

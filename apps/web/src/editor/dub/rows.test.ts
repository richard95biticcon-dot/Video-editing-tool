import { spokenLines } from '@cutroom/core';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../ai/claude', () => ({ ask: vi.fn(), material: vi.fn() }));
vi.mock('../../state/project', () => ({ getProject: vi.fn() }));

const { Film } = await import('../../review/testing');
const { asList, fitOf, fromList, rowsOf, rowsSpoken } = await import('./rows');

const rows = (film = Film.finished()) => rowsOf(film.project, film.seq, film.transcripts);

describe('the lines of a video', () => {
  it('are what is said, then what is written, with one number each', () => {
    const all = rows();
    expect(all.map((r) => r.id)).toEqual(all.map((_, i) => String(i + 1)));
    expect(all[0]).toMatchObject({ text: 'My pan used to burn every single egg.', at: expect.closeTo(0.05, 1), room: expect.any(Number) });
    expect(all.filter((r) => r.written).map((r) => r.text)).toEqual(['My eggs kept *burning*', 'Shop now']);
    expect(all.filter((r) => r.written).every((r) => r.room === undefined)).toBe(true);
  });

  it('keep their translation when something before them is cut out', () => {
    const film = Film.finished();
    const before = rows(film);
    film.run('delete_ranges', { ranges: [{ start: 0, end: before[1]!.at! - 0.05 }] });
    const after = rows(film);
    expect(after[0]!.key).toBe(before[1]!.key);
    expect(after[0]!.id).toBe('1');
  });

  it('are told apart when somebody says the same twice', () => {
    const film = new Film('edit');
    film.transcripts.talk!.words = ['Yes.', 'No.', 'Yes.'].map((text, i) => ({ text, start: 1 + i * 3, end: 2.5 + i * 3 }));
    film.run('add_clip', { assetId: 'talk', at: 0, from: 0, duration: 12 });
    film.run('add_text', { text: 'Yes.', at: 0, duration: 3 });
    expect(rows(film).map((r) => r.key)).toEqual(['said 1 Yes.', 'said 1 No.', 'said 2 Yes.', 'written 1 Yes.']);
  });
});

describe('a line', () => {
  const [row] = rows();
  it('says whether its translation can be said in time', () => {
    const room = { ...row!, room: 2 };
    expect(fitOf(room, 'x'.repeat(30))).toEqual({ is: 'fine', pace: 1 });
    expect(fitOf(room, 'x'.repeat(39))).toEqual({ is: 'hurried', pace: 1.3 });
    expect(fitOf(room, 'x'.repeat(80))).toEqual({ is: 'over', pace: 1.4 });
    expect(fitOf(room, '')).toEqual({ is: 'fine', pace: 1 });
    expect(fitOf({ ...room, room: undefined } as never, 'x'.repeat(80)).is).toBe('fine');
  });

  it('that is spoken already is measured by its own voice', () => {
    const film = Film.finished();
    const lines = rows(film).slice(0, 1).map((r) => r.line!);
    // Thirty letters, for which this voice needs four seconds instead of two.
    film.asset('music', { duration: 4 });
    const { at, until, latest, text: original, clipIds } = lines[0]!;
    film.run('dub_sequence', { language: 'de', lines: [{ at, until, latest, original, clipIds, text: 'x'.repeat(30), assetId: 'music' }], captions: false });
    const [spoken] = rowsSpoken(film.seq);
    expect(spoken).toMatchObject({ text: original, now: 'x'.repeat(30), id: '1' });
    expect(spoken!.room).toBeCloseTo(spokenLines(film.seq)[0]!.room / 2, 1);
    expect(spoken!.speed).toBeGreaterThan(1);
  });
});

describe('a translation from elsewhere', () => {
  const list = [{ key: 'a', id: '1', text: 'Hello.' }, { key: 'b', id: '2', text: 'FREE\nTODAY' }, { key: 'c', id: '3', text: 'Open 24/7' }];
  it('goes out and comes back with numbers, a title with its line breaks', () => {
    expect(asList(list)).toBe('1. Hello.\n2. FREE / TODAY\n3. Open 24/7');
    expect(fromList(list, '1. Hallo.\n2. HEUTE / GRATIS\n3. Offen 24/7')).toEqual({ a: 'Hallo.', b: 'HEUTE\nGRATIS', c: 'Offen 24/7' });
    expect(fromList(list, 'Hallo.\nHEUTE\nOffen')).toEqual({ a: 'Hallo.', b: 'HEUTE', c: 'Offen' });
    expect(fromList(list, 'Hallo.\nHEUTE')).toBeNull();
  });
});

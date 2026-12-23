/** What the copilot is told about the project when somebody presses send. */
import { emptyHistory } from '@cutroom/core';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, FontFace: class {}, document: { hidden: false, addEventListener() {}, querySelector: () => null, fonts: { add() {}, delete() {} } }, location: { pathname: '/p/x/edit', search: '' }, history: { pushState() {}, replaceState() {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
});
vi.mock('../../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { Film } = await import('../../review/testing');
const { useProjectStore } = await import('../../state/project');
const { editorBlock } = await import('./prompt');
type Film = InstanceType<typeof Film>;

/** The line of the block that begins with these words. */
function told(film: Film, start: string): string {
  useProjectStore.setState({ status: 'ready', project: film.project, history: emptyHistory(), transcripts: film.transcripts as never, selection: [], client: null });
  return editorBlock({ timeline: '', abilities: '', stopped: false, planFirst: false }).split('\n').find((line) => line.startsWith(start))!;
}

describe('the finished videos', () => {
  it('have the numbers of the clips on their page, whatever the order they were made in', () => {
    const film = new Film('clip');
    const rough = film.seq.id;
    film.run('add_candidates', { assetId: 'talk', candidates: [{ start: 1, end: 7, title: 'Eggs', score: 60 }, { start: 8, end: 14, title: 'Weight', score: 90 }, { start: 14, end: 20, title: 'Nothing sticks', score: 75 }] });
    const made = (title: string): string => {
      film.run('build_clips', { candidateIds: [film.project.clip.candidates.find((c) => c.title === title)!.id] });
      return film.project.clip.candidates.find((c) => c.title === title)!.sequenceId!;
    };
    const [eggs, weight, nothing] = [made('Eggs'), made('Weight'), made('Nothing sticks')];
    film.run('activate_sequence', { sequenceId: weight });
    film.run('duplicate_sequence', { name: 'Weight, wide' });
    const wide = film.seq.id;
    film.run('activate_sequence', { sequenceId: nothing });
    const line = told(film, 'Open sequence:');
    expect(line).toMatch(new RegExp(`^Open sequence: 2 ${nothing} "Nothing sticks", 9:16, `));
    expect(line).toContain(`Others, numbered in the order of their page: 1 ${weight} "Weight", ${wide} "Weight, wide", 3 ${eggs} "Eggs", ${rough} `);
  });

  it('come in the order of the page in an ad project too', () => {
    const film = Film.finished();
    const ids = ['Pan · H10 · 9:16', 'Pan · H2 · 9:16', 'Pan · H1 · 9:16'].map((name) => {
      film.run('duplicate_sequence', { name });
      return film.seq.id;
    });
    film.project = { ...film.project, ad: { ...film.project.ad, variants: ids.map((sequenceId, i) => ({ id: `var_${i}`, sequenceId, scriptId: 'scr', hookId: null, aspect: '9:16', status: 'built' })) as never } };
    expect(told(film, 'Open sequence:')).toMatch(new RegExp(`^Open sequence: 1 ${ids[2]} .* Others, numbered in the order of their page: 2 ${ids[1]} "Pan · H2 · 9:16", 3 ${ids[0]} "Pan · H10 · 9:16", seq_`));
  });

  it('are plain names while there is nothing that a page could show', () => {
    const film = Film.finished('edit');
    const { id } = film.seq;
    film.run('duplicate_sequence', { name: 'Copy' });
    expect(told(film, 'Open sequence:')).toMatch(new RegExp(`^Open sequence: ${film.seq.id} "Copy", .* Others: ${id} "`));
  });
});

describe('the library', () => {
  it('names its files while there are few, and counts them when there are many', () => {
    const film = new Film('edit');
    expect(told(film, 'Library:')).toBe('Library: 2 videos, 2 images, 1 sound, 1 transcript.');
    film.run('remove_assets', { assetIds: ['still', 'logo', 'broll'] });
    film.asset('talk', { tags: ['kitchen'], description: 'A woman at a stove.' });
    expect(told(film, 'Library:')).toBe('Library: talk "talk.mp4" (video, talking-head, 60s, 1080x1920, transcript); music "music.mp3" (audio, music, 60s).');
    film.run('remove_assets', { assetIds: ['talk', 'music'] });
    expect(told(film, 'Library:')).toBe('Library: empty.');
  });
});

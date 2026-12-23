import { describe, expect, it } from 'vitest';
import { Film } from '../testing';

/** Talks from the third second on. */
const slow = (): Film => {
  const film = new Film('clip');
  film.run('add_clip', { assetId: 'broll', at: 0, duration: 2 });
  film.run('add_clip', { assetId: 'talk', at: 2, from: 0.9, to: 12.17 });
  return film;
};

describe('the opening', () => {
  it('wants something said or written at once, and can start at the first word', () => {
    const film = slow();
    expect(film.found('no-hook')).toMatchObject([{ severity: 'problem', at: 0, fix: { label: 'Start at the first word' } }]);
    expect(film.fix('no-hook')).toEqual([]);
    expect(film.found('cut-word')).toEqual([]);
  });

  it('is happy with text, unless it is an essay', () => {
    const film = slow();
    const { clipId } = film.run('add_text', { text: 'Stop buying new pans', at: 0, duration: 2 });
    expect(film.found('no-hook')).toEqual([]);
    film.run('set_text', { clipIds: [clipId as string], text: 'Here is everything that I wish somebody had told me about pans before I bought six of them' });
    expect(film.found('long-hook')).toMatchObject([{ severity: 'tip' }]);
  });

  it('offers the line that was written for this clip', () => {
    const film = new Film('clip');
    film.run('add_clip', { assetId: 'broll', at: 0, duration: 8 });
    film.run('add_candidates', { assetId: 'talk', candidates: [{ start: 0, end: 8, title: 'Pan', headline: 'The pan nobody returns' }] });
    const [candidate] = film.project.clip.candidates;
    film.project = { ...film.project, clip: { ...film.project.clip, candidates: [{ ...candidate!, sequenceId: film.seq.id }] } };
    expect(film.found('no-hook')).toMatchObject([{ fix: { label: 'Write "The pan nobody returns"' } }]);
    expect(film.fix('no-hook')).toEqual([]);
  });

  it('does not judge speech it cannot read yet, or long landscape videos', () => {
    const film = new Film('clip');
    film.run('add_clip', { assetId: 'talk', at: 0, duration: 8 });
    film.transcripts = {};
    expect(film.found('no-hook')).toEqual([]);
    const long = new Film('edit');
    long.run('set_sequence', { aspect: '16:9' });
    long.run('add_clip', { assetId: 'broll', at: 0, duration: 8 });
    expect(long.found('no-hook')).toEqual([]);
  });

  it('hears silence at the start', () => {
    const film = slow();
    film.run('add_text', { text: 'Stop buying new pans', at: 0.5, duration: 1.5 });
    film.run('set_audio', { clipIds: [film.track('main').clips[0]!.id], muted: true });
    const [found] = film.found('quiet-start');
    expect(found!.detail).toContain('after 2.1 seconds');
    expect(found!.fix).toBeUndefined();
    film.run('add_clip', { assetId: 'music', at: 0, duration: 8 });
    expect(film.found('quiet-start')).toEqual([]);
  });

  it('puts movement into a still opening', () => {
    const film = new Film('clip');
    film.run('add_clip', { assetId: 'still', at: 0, duration: 3, role: 'main' });
    film.run('add_clip', { assetId: 'broll', at: 3, duration: 3 });
    expect(film.found('still-start')).toMatchObject([{ severity: 'tip' }]);
    expect(film.fix('still-start')).toEqual([]);
  });

  it('cuts a logo intro, but not a logo in a corner', () => {
    const film = new Film('clip');
    film.run('add_solid', { color: '#ffffff', at: 0, duration: 2, role: 'main' });
    film.run('add_clip', { assetId: 'logo', at: 0, duration: 2, role: 'overlay' });
    film.run('add_clip', { assetId: 'broll', at: 2, duration: 5 });
    expect(film.found('logo-intro')).toMatchObject([{ severity: 'problem', fix: { label: 'Cut the intro' } }]);
    expect(film.fix('logo-intro')).toEqual([]);
    expect(film.track('main').clips[0]!.assetId).toBe('broll');
    film.run('add_clip', { assetId: 'logo', at: 0, duration: 4, role: 'overlay' });
    expect(film.found('logo-intro')).toEqual([]);
  });

  it('does not let the first frame be empty', () => {
    const film = new Film('clip');
    const { clipId } = film.run('add_clip', { assetId: 'broll', at: 0, duration: 5 });
    film.run('set_motion', { clipIds: [clipId as string], in: { id: 'fade' } });
    expect(film.found('fade-in')).toHaveLength(1);
    expect(film.fix('fade-in')).toEqual([]);
    film.run('set_transition', { clipIds: [clipId as string], type: 'dissolve', seconds: 0.5 });
    expect(film.found('fade-in')).toHaveLength(1);
    expect(film.fix('fade-in')).toEqual([]);
  });

  it('shows the first line from the first frame, which many people see as a still picture', () => {
    const film = new Film('clip');
    film.run('add_clip', { assetId: 'broll', at: 0, duration: 5 });
    const { clipId } = film.run('add_text', { text: 'Nothing sticks', at: 0, duration: 3, in: { id: 'fade' } });
    expect(film.found('fade-in')).toEqual([]);
    expect(film.found('late-line')).toMatchObject([{ severity: 'tip', clipIds: [clipId], fix: { label: 'Show it from the first frame' } }]);
    expect(film.fix('late-line')).toEqual([]);
    // With a cover of its own the feed shows that.
    film.run('set_motion', { clipIds: [clipId as string], in: { id: 'fade' } });
    film.run('set_cover', { at: 2 });
    expect(film.found('late-line')).toEqual([]);
  });
});

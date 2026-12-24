import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { episodeNotes, showArt } from './episode';

const show = (e: Editor) => e.project.brand.show;

describe('what players show for an episode', () => {
  it('is what somebody wrote for the podcast, or else the names of the timeline and the brand', () => {
    const e = new Editor();
    e.run('set_sequence', { name: 'Nine people' });
    expect(episodeNotes(e.project, e.seq)).toEqual({ title: 'Nine people' });
    e.run('set_brand', { name: 'Halden' });
    expect(episodeNotes(e.project, e.seq)).toEqual({ title: 'Nine people', show: 'Halden', by: 'Halden' });
    e.run('set_brand', { show: { name: 'Night Shift' } });
    e.run('set_sequence', { episode: { number: 12 }, posts: { podcast: { title: 'Nine people and one oven ', text: 'Ruth on baking at night.' } } });
    expect(episodeNotes(e.project, e.seq)).toEqual({ title: 'Nine people and one oven', show: 'Night Shift', by: 'Halden', number: 12, about: 'Ruth on baking at night.' });
    e.run('set_brand', { show: { by: 'Tom Hale' } });
    e.run('set_sequence', { episode: { season: 2 } });
    expect(episodeNotes(e.project, e.seq)).toMatchObject({ show: 'Night Shift', by: 'Tom Hale', number: 12, season: 2 });
  });

  it('can be taken away again, field by field', () => {
    const e = new Editor();
    e.run('set_brand', { show: { name: 'Night Shift', artAssetId: 'ast_still' } });
    expect(show(e)).toEqual({ name: 'Night Shift', by: '', artAssetId: 'ast_still' });
    expect(showArt(e.project)?.id).toBe('ast_still');
    e.run('remove_assets', { assetIds: ['ast_still'] });
    expect(show(e)).toEqual({ name: 'Night Shift', by: '', artAssetId: null });
    expect(showArt(e.project)).toBeNull();
    e.run('set_brand', { show: { name: '' } });
    expect(e.project.brand).not.toHaveProperty('show');
    e.run('set_brand', { show: { name: 'Night Shift' } });
    e.run('set_brand', { show: null });
    expect(e.project.brand).not.toHaveProperty('show');
    e.run('set_sequence', { episode: { number: 3, season: 1 } });
    e.run('set_sequence', { episode: { season: null } });
    expect(e.seq.episode).toEqual({ number: 3 });
    e.run('set_sequence', { episode: { number: null } });
    expect(e.seq).not.toHaveProperty('episode');
    expect(() => e.run('set_brand', { show: { artAssetId: 'ast_gone' } })).toThrow();
  });

  it('goes with a copy in another shape, and not with a passage that becomes a video of its own', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', from: 0, to: 20 });
    e.run('set_sequence', { episode: { number: 12 } });
    const made = (output: { sequenceId: string }) => e.project.sequences[output.sequenceId]!;
    expect(made(e.run('duplicate_sequence', { aspect: '1:1', activate: false })).episode).toEqual({ number: 12 });
    expect(made(e.run('copy_passage', { ranges: [{ start: 4, end: 9 }], activate: false })).episode).toBeUndefined();
  });
});
